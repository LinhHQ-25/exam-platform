from datetime import timedelta
from decimal import Decimal

from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy import select
from sqlalchemy.orm import Session, joinedload

from app import audit, photos
from app.api import Id, Page, whole
from app.access import not_found, own_attempt, own_attempt_locked, teacher_attempt
from app.database import get_db
from app.grading import (
    GRACE,
    MAX_EXTRA,
    appeal_until,
    details_visible,
    exam_items,
    expire_if_needed,
    finalize,
    lock_attempt,
    recompute,
    score10,
    student_score,
    total_points,
)
from app.models import Answer, Attempt, AuditLog, ExamQuestion, ProctorEvent, User, UserSession
from app.realtime import hub
from app.schemas import (
    AnswerIn,
    AnswerPhotoOut,
    AppealBrief,
    AttemptChoice,
    AttemptClock,
    AttemptOut,
    AttemptQuestion,
    AttemptResult,
    AttemptReview,
    ChoiceOut,
    EventIn,
    EventOut,
    ExtendIn,
    GradeIn,
    HistoryEntry,
    ReopenIn,
    ResultQuestion,
    ReviewAnswer,
    SavedAnswer,
)
from app.security import get_current_session, require_role
from app.timeutil import aware, now

router = APIRouter(prefix="/attempts", tags=["Làm bài"])
student_only = require_role("student")
teacher_only = require_role("teacher")

EVENT_LABELS = {
    "no_face": "Không thấy khuôn mặt",
    "multi_face": "Có người khác trong khung hình",
    "phone": "Có điện thoại trong khung hình",
    "book": "Có sách vở trong khung hình",
    "tab_hidden": "Rời khỏi trang làm bài",
    "fullscreen_exit": "Thoát toàn màn hình",
    "camera_off": "Tắt hoặc mất camera",
    "paste": "Dán nội dung từ ngoài",
    "new_device": "Mở bài trên thiết bị khác",
    "photo": "Chụp bài viết tay",
}
# Việc được phép làm, ghi lại để giảng viên biết chứ không phải cảnh báo.
NEUTRAL_EVENTS = {"photo"}


def photos_of(found: dict[int, list], question_id: int) -> list[AnswerPhotoOut]:
    return [AnswerPhotoOut.model_validate(photo) for photo in found.get(question_id, [])]


def attempt_payload(attempt: Attempt) -> AttemptOut:
    items = exam_items(attempt)
    questions = []
    for question_id in attempt.question_order:
        item = items.get(question_id)
        if item is None:
            continue
        by_id = {choice.id: choice for choice in item.question.choices}
        order = attempt.choice_order.get(str(question_id)) or list(by_id)
        questions.append(
            AttemptQuestion(
                id=question_id,
                kind=item.question.kind,
                content=item.question.content,
                images=item.question.images,
                points=item.points,
                choices=[AttemptChoice(id=cid, content=by_id[cid].content) for cid in order if cid in by_id],
            )
        )
    return AttemptOut(
        id=attempt.id,
        assignment_id=attempt.assignment_id,
        title=attempt.assignment.title,
        class_name=attempt.assignment.classroom.name,
        started_at=attempt.started_at,
        deadline_at=attempt.deadline_at,
        submitted_at=attempt.submitted_at,
        server_time=now(),
        proctoring=attempt.assignment.proctoring,
        open_book=attempt.assignment.open_book,
        photo_limit=photos.MAX_PER_QUESTION if attempt.assignment.allow_photos else 0,
        questions=questions,
        answers=[
            SavedAnswer(question_id=a.question_id, choice_ids=a.choice_ids or [], text=a.text or "")
            for a in attempt.answers
        ],
        photos=[AnswerPhotoOut.model_validate(photo) for found in photos.by_question(attempt).values() for photo in found],
    )


def add_event(db: Session, attempt: Attempt, student: User, kind: str, detail: str = "") -> None:
    current = now()
    db.add(ProctorEvent(attempt_id=attempt.id, kind=kind, detail=detail, at=current))
    db.commit()
    if kind in NEUTRAL_EVENTS:
        return
    hub.publish(
        attempt.assignment_id,
        {
            "type": "event",
            "student_id": student.id,
            "student_name": student.full_name,
            "kind": kind,
            "label": EVENT_LABELS[kind],
            "at": current.isoformat(),
        },
    )


def follow_device(db: Session, attempt: Attempt, session: UserSession) -> bool:
    """Bài đang làm được mở ở phiên đăng nhập khác: vẫn cho làm tiếp (máy hỏng, hết pin) nhưng ghi nhận lại.

    Trả về True nếu đã ghi, tức là giao dịch vừa kết thúc và khoá trên bài làm không còn.
    """
    if attempt.submitted_at is not None or attempt.session_id == session.id:
        return False
    first = attempt.session_id is None
    attempt.session_id = session.id
    if first:
        db.commit()
    else:
        add_event(db, attempt, session.user, "new_device")
    return True


def writable(db: Session, attempt: Attempt) -> None:
    if expire_if_needed(db, attempt) or attempt.submitted_at is not None:
        raise HTTPException(status.HTTP_409_CONFLICT, "Bài đã nộp, không sửa được nữa.")
    if now() > aware(attempt.deadline_at) + GRACE:
        raise HTTPException(status.HTTP_409_CONFLICT, "Đã hết giờ làm bài.")


@router.get("/{attempt_id}", response_model=AttemptOut)
def get_attempt(
    attempt_id: Id,
    user: User = Depends(student_only),
    session: UserSession = Depends(get_current_session),
    db: Session = Depends(get_db),
):
    attempt = own_attempt(attempt_id, user, db)
    expire_if_needed(db, attempt)
    follow_device(db, attempt, session)
    return attempt_payload(attempt)


@router.get("/{attempt_id}/clock", response_model=AttemptClock)
def clock(attempt_id: Id, user: User = Depends(student_only), db: Session = Depends(get_db)):
    """Trang làm bài hỏi vài chục giây một lần: giảng viên có thể vừa cộng giờ hoặc thu bài."""
    row = db.execute(
        select(Attempt.deadline_at, Attempt.submitted_at).where(Attempt.id == attempt_id, Attempt.student_id == user.id)
    ).one_or_none()
    if row is None:
        raise not_found("Không tìm thấy bài làm")
    return AttemptClock(deadline_at=row.deadline_at, server_time=now(), submitted=row.submitted_at is not None)


@router.put("/{attempt_id}/answers/{question_id}", response_model=SavedAnswer)
def save_answer(
    attempt_id: Id,
    question_id: Id,
    data: AnswerIn,
    user: User = Depends(student_only),
    session: UserSession = Depends(get_current_session),
    db: Session = Depends(get_db),
):
    attempt = own_attempt_locked(attempt_id, user, db)
    if follow_device(db, attempt, session):
        attempt = own_attempt_locked(attempt_id, user, db)
    writable(db, attempt)
    item = db.get(ExamQuestion, (attempt.assignment.exam_id, question_id), options=[joinedload(ExamQuestion.question)])
    if item is None:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "Câu hỏi không có trong bài")
    valid = {choice.id for choice in item.question.choices}
    choice_ids = sorted(set(data.choice_ids))
    if not set(choice_ids) <= valid:
        raise HTTPException(status.HTTP_422_UNPROCESSABLE_CONTENT, "Đáp án không thuộc câu hỏi này")
    if item.question.kind == "single" and len(choice_ids) > 1:
        raise HTTPException(status.HTTP_422_UNPROCESSABLE_CONTENT, "Câu này chỉ chọn một đáp án")
    answer = db.get(Answer, (attempt.id, question_id))
    if answer is None:
        answer = Answer(attempt_id=attempt.id, question_id=question_id)
        db.add(answer)
    answer.choice_ids = choice_ids if item.question.kind != "essay" else []
    answer.text = data.text if item.question.kind == "essay" else ""
    answer.saved_at = now()
    saved = SavedAnswer(question_id=question_id, choice_ids=answer.choice_ids, text=answer.text)
    assignment_id, student_id = attempt.assignment_id, attempt.student_id
    db.commit()
    hub.publish(assignment_id, {"type": "progress", "student_id": student_id})
    return saved


@router.post("/{attempt_id}/submit", response_model=AttemptResult)
def submit(attempt_id: Id, user: User = Depends(student_only), db: Session = Depends(get_db)):
    attempt = lock_attempt(db, own_attempt(attempt_id, user, db))
    if attempt.submitted_at is None:
        expired = now() > aware(attempt.deadline_at) + GRACE
        finalize(db, attempt, automatic=expired)
        db.commit()
        db.refresh(attempt)
    return result_of(attempt)


@router.post("/{attempt_id}/events", status_code=status.HTTP_204_NO_CONTENT)
def report_event(attempt_id: Id, data: EventIn, user: User = Depends(student_only), db: Session = Depends(get_db)):
    attempt = own_attempt(attempt_id, user, db)
    if attempt.submitted_at is not None:
        return
    current = now()
    recent = [e for e in attempt.events if e.kind == data.kind and current - aware(e.at) < timedelta(seconds=10)]
    if recent:
        return
    add_event(db, attempt, user, data.kind, data.detail.strip())


def appeal_briefs(attempt: Attempt) -> dict[int, AppealBrief]:
    return {appeal.question_id: AppealBrief.model_validate(appeal) for appeal in attempt.appeals}


def result_of(attempt: Attempt) -> AttemptResult:
    assignment = attempt.assignment
    visible = details_visible(assignment)
    score, pending = student_score(attempt)
    total = total_points(assignment)
    items = exam_items(attempt)
    answers = {answer.question_id: answer for answer in attempt.answers}
    appeals = appeal_briefs(attempt)
    pages = photos.by_question(attempt) if visible else {}
    questions = []
    if visible and attempt.submitted_at:
        for question_id in attempt.question_order:
            item = items.get(question_id)
            if item is None:
                continue
            answer = answers.get(question_id)
            done = answer is not None and answer.grade_status in ("auto", "reviewed")
            by_id = {choice.id: choice for choice in item.question.choices}
            order = attempt.choice_order.get(str(question_id)) or list(by_id)
            questions.append(
                ResultQuestion(
                    id=question_id,
                    kind=item.question.kind,
                    content=item.question.content,
                    images=item.question.images,
                    points=item.points,
                    choices=[ChoiceOut.model_validate(by_id[cid]) for cid in order if cid in by_id] or None,
                    choice_ids=answer.choice_ids if answer else [],
                    text=answer.text if answer else "",
                    photos=photos_of(pages, question_id),
                    earned=answer.points if done else None,
                    grade_status=answer.grade_status if answer else "auto",
                    feedback=answer.feedback if done else "",
                    explanation=item.question.explanation or None,
                    appeal=appeals.get(question_id),
                )
            )
    shown = score if visible and pending == 0 else None
    return AttemptResult(
        attempt_id=attempt.id,
        title=assignment.title,
        submitted_at=attempt.submitted_at,
        auto_submitted=attempt.auto_submitted,
        score=shown,
        total_points=total,
        score10=score10(shown, total),
        pending=pending,
        details_visible=visible,
        appeal_until=appeal_until(attempt) if visible else None,
        questions=questions,
    )


@router.get("/{attempt_id}/result", response_model=AttemptResult)
def get_result(attempt_id: Id, user: User = Depends(student_only), db: Session = Depends(get_db)):
    attempt = own_attempt(attempt_id, user, db)
    expire_if_needed(db, attempt)
    if attempt.submitted_at is None:
        raise HTTPException(status.HTTP_409_CONFLICT, "Bài chưa nộp.")
    return result_of(attempt)


# ---------- Giảng viên ----------


def review_of(attempt: Attempt) -> AttemptReview:
    answers = {answer.question_id: answer for answer in attempt.answers}
    appeals = appeal_briefs(attempt)
    pages = photos.by_question(attempt)
    rows = []
    for position, item in enumerate(attempt.assignment.exam.items, start=1):
        answer = answers.get(item.question_id)
        rows.append(
            ReviewAnswer(
                question_id=item.question_id,
                position=position,
                kind=item.question.kind,
                content=item.question.content,
                images=item.question.images,
                points=item.points,
                choices=[ChoiceOut.model_validate(choice) for choice in item.question.choices],
                rubric=item.question.rubric,
                explanation=item.question.explanation,
                choice_ids=answer.choice_ids if answer else [],
                text=answer.text if answer else "",
                photos=photos_of(pages, item.question_id),
                transcript=answer.transcript if answer else "",
                earned=answer.points if answer else None,
                grade_status=answer.grade_status if answer else "auto",
                feedback=answer.feedback if answer else "",
                ai_points=answer.ai_points if answer else None,
                ai_feedback=answer.ai_feedback if answer else "",
                ai_error=answer.ai_error if answer else "",
                appeal=appeals.get(item.question_id),
            )
        )
    return AttemptReview(
        attempt_id=attempt.id,
        assignment_id=attempt.assignment_id,
        assignment_title=attempt.assignment.title,
        class_name=attempt.assignment.classroom.name,
        student_name=attempt.student.full_name,
        student_email=attempt.student.email,
        student_code=attempt.student.student_code,
        started_at=attempt.started_at,
        submitted_at=attempt.submitted_at,
        auto_submitted=attempt.auto_submitted,
        score=attempt.score,
        total_points=total_points(attempt.assignment),
        answers=rows,
        events=[EventOut.model_validate(event) for event in attempt.events],
    )


@router.get("/{attempt_id}/review", response_model=AttemptReview)
def review(attempt_id: Id, user: User = Depends(teacher_only), db: Session = Depends(get_db)):
    attempt = teacher_attempt(attempt_id, user, db)
    expire_if_needed(db, attempt)
    return review_of(attempt)


HISTORY_ACTIONS = ("graded", "ai_requested", "appeal_resolved", "key_changed", "attempt_extended", "attempt_reopened")


@router.get("/{attempt_id}/history", response_model=Page[HistoryEntry])
def history(attempt_id: Id, user: User = Depends(teacher_only), db: Session = Depends(get_db)):
    """Ai đã sửa điểm bài này, lúc nào, từ bao nhiêu thành bao nhiêu."""
    attempt = teacher_attempt(attempt_id, user, db)
    rows = db.scalars(
        select(AuditLog)
        .options(joinedload(AuditLog.actor))
        .where(
            AuditLog.entity == "attempt", AuditLog.entity_id == attempt.id, AuditLog.action.in_(HISTORY_ACTIONS)
        )
        .order_by(AuditLog.at.desc(), AuditLog.id.desc())
        .limit(100)
    ).all()
    return whole([
        HistoryEntry(at=row.at, actor=row.actor.full_name if row.actor else "", action=row.action, detail=row.detail)
        for row in rows
    ])


def position_in_exam(attempt: Attempt, question_id: Id) -> int:
    return [item.question_id for item in attempt.assignment.exam.items].index(question_id) + 1


def essay_answer(db: Session, attempt: Attempt, question_id: Id) -> tuple[Answer, Decimal]:
    if attempt.submitted_at is None:
        raise HTTPException(status.HTTP_409_CONFLICT, "Sinh viên chưa nộp bài.")
    item = exam_items(attempt).get(question_id)
    answer = db.get(Answer, (attempt.id, question_id))
    if item is None or answer is None or item.question.kind != "essay":
        raise HTTPException(status.HTTP_404_NOT_FOUND, "Không tìm thấy câu tự luận này")
    return answer, item.points


@router.put("/{attempt_id}/answers/{question_id}/grade", response_model=AttemptReview)
def grade(
    attempt_id: Id,
    question_id: Id,
    data: GradeIn,
    user: User = Depends(teacher_only),
    db: Session = Depends(get_db),
):
    attempt = lock_attempt(db, teacher_attempt(attempt_id, user, db))
    answer, maximum = essay_answer(db, attempt, question_id)
    if data.points > maximum:
        raise HTTPException(status.HTTP_422_UNPROCESSABLE_CONTENT, f"Câu này tối đa {maximum} điểm.")
    audit.record(
        db,
        user,
        "graded",
        "attempt",
        attempt.id,
        position=position_in_exam(attempt, question_id),
        old=answer.points if answer.grade_status == "reviewed" else None,
        new=data.points,
        ai=answer.ai_points,
    )
    answer.points = data.points
    answer.feedback = data.feedback
    answer.grade_status = "reviewed"
    recompute(attempt)
    db.commit()
    db.refresh(attempt)
    hub.publish(attempt.assignment_id, {"type": "attempt", "student_id": attempt.student_id})
    return review_of(attempt)


def add_minutes(attempt: Attempt, minutes: int) -> None:
    if attempt.extra_minutes + minutes > MAX_EXTRA:
        left = MAX_EXTRA - attempt.extra_minutes
        raise HTTPException(
            status.HTTP_409_CONFLICT, f"Mỗi bài được cộng nhiều nhất {MAX_EXTRA} phút, bài này còn cộng được {left} phút."
        )
    attempt.extra_minutes += minutes


@router.post("/{attempt_id}/extend", response_model=AttemptClock)
def extend(attempt_id: Id, data: ExtendIn, user: User = Depends(teacher_only), db: Session = Depends(get_db)):
    """Cộng giờ cho riêng một sinh viên, ví dụ khi máy hỏng giữa chừng. Trang làm bài tự nhận hạn mới."""
    attempt = lock_attempt(db, teacher_attempt(attempt_id, user, db))
    if attempt.submitted_at is not None:
        raise HTTPException(status.HTTP_409_CONFLICT, "Sinh viên đã nộp bài. Dùng Mở lại bài nếu cần cho làm tiếp.")
    add_minutes(attempt, data.minutes)
    attempt.deadline_at = max(aware(attempt.deadline_at), now()) + timedelta(minutes=data.minutes)
    audit.record(db, user, "attempt_extended", "attempt", attempt.id, minutes=data.minutes)
    db.commit()
    hub.publish(attempt.assignment_id, {"type": "attempt", "student_id": attempt.student_id})
    return AttemptClock(deadline_at=attempt.deadline_at, server_time=now(), submitted=False)


@router.post("/{attempt_id}/reopen", response_model=AttemptClock)
def reopen(attempt_id: Id, data: ReopenIn, user: User = Depends(teacher_only), db: Session = Depends(get_db)):
    """Cho làm tiếp bài đã nộp, ví dụ khi bấm nộp nhầm. Câu trả lời cũ giữ nguyên, điểm đã chấm bị bỏ."""
    attempt = lock_attempt(db, teacher_attempt(attempt_id, user, db))
    if attempt.submitted_at is None:
        raise HTTPException(status.HTTP_409_CONFLICT, "Sinh viên vẫn đang làm bài. Dùng Cộng giờ nếu cần thêm thời gian.")
    if details_visible(attempt.assignment):
        raise HTTPException(status.HTTP_409_CONFLICT, "Đáp án của bài này đã được công bố nên không mở lại được.")
    add_minutes(attempt, data.minutes)
    attempt.submitted_at, attempt.auto_submitted = None, False
    attempt.deadline_at = now() + timedelta(minutes=data.minutes)
    for answer in attempt.answers:
        answer.points, answer.grade_status, answer.feedback = None, "auto", ""
        answer.ai_points, answer.ai_feedback, answer.ai_error, answer.transcript = None, "", "", ""
    recompute(attempt)
    audit.record(db, user, "attempt_reopened", "attempt", attempt.id, minutes=data.minutes, reason=data.reason)
    db.commit()
    hub.publish(attempt.assignment_id, {"type": "attempt", "student_id": attempt.student_id})
    return AttemptClock(deadline_at=attempt.deadline_at, server_time=now(), submitted=False)


@router.post("/{attempt_id}/answers/{question_id}/regrade", response_model=AttemptReview)
def regrade(attempt_id: Id, question_id: Id, user: User = Depends(teacher_only), db: Session = Depends(get_db)):
    from app import ai

    attempt = lock_attempt(db, teacher_attempt(attempt_id, user, db))
    answer, _ = essay_answer(db, attempt, question_id)
    if not ai.enabled():
        raise HTTPException(status.HTTP_409_CONFLICT, "Chưa cấu hình AI nên chưa chấm tự động được.")
    audit.record(db, user, "ai_requested", "attempt", attempt.id, position=position_in_exam(attempt, question_id))
    answer.grade_status = "waiting_ai"
    answer.ai_error = answer.transcript = ""  # đọc lại ảnh từ đầu, phòng khi lần trước đọc nhầm
    answer.points = None
    recompute(attempt)
    db.commit()
    db.refresh(attempt)
    return review_of(attempt)
