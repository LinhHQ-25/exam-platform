"""Nộp bài, chấm trắc nghiệm và tính điểm."""

import random
import re
from datetime import datetime, timedelta
from decimal import ROUND_HALF_UP, Decimal

from sqlalchemy import and_, func, or_, select
from sqlalchemy.orm import Session, aliased, object_session

from app import ai
from app.models import Answer, Assignment, Attempt, ExamQuestion, Question
from app.realtime import hub
from app.timeutil import aware, now

# Cho phép lưu muộn một chút vì mạng chậm hoặc đồng hồ máy lệch.
GRACE = timedelta(seconds=30)
REVIEWED = ("auto", "reviewed")
# Tổng số phút nhiều nhất được cộng riêng cho một sinh viên.
MAX_EXTRA = 240
# Phương án nhắc tới phương án khác ("Cả A và B", "Tất cả đều đúng") thì xáo thứ tự sẽ làm sai nghĩa.
REFERS_TO_OTHERS = re.compile(
    r"^\W*(?:(?:chỉ|cả)\s+)?[A-H]\s*(?:,|và|&|;|hoặc)\s*[A-H]\b"
    r"|\b(?:phương\s+án|đáp\s+án|câu|ý)\s+[A-H]\b"
    r"|\b(?:tất\s+cả|cả)\b.*\b(?:trên|đều\s+đúng|đều\s+sai|đúng|sai)\W*$"
    r"|\bkhông\s+(?:có\s+)?(?:phương\s+án|đáp\s+án|câu|ý)\s+nào\b"
    r"|\b(?:all|none|both)\s+of\s+(?:the\s+)?(?:above|these)\b",
    re.IGNORECASE,
)


def fixed_order(options: list[str]) -> bool:
    return any(REFERS_TO_OTHERS.search(option) for option in options)


def exam_items(attempt: Attempt) -> dict[int, ExamQuestion]:
    return {item.question_id: item for item in attempt.assignment.exam.items}


def total_points(assignment: Assignment) -> Decimal:
    return sum((item.points for item in assignment.exam.items), Decimal(0))


def score10(score: Decimal | None, total: Decimal) -> Decimal | None:
    if score is None or not total:
        return None
    return (score * 10 / total).quantize(Decimal("0.01"), rounding=ROUND_HALF_UP)


def state_of(assignment: Assignment) -> str:
    current = now()
    if current < aware(assignment.opens_at):
        return "upcoming"
    if current > aware(assignment.closes_at):
        return "closed"
    return "open"


def finished(assignment: Assignment) -> bool:
    """Bài đã đóng và không còn ai đang làm. Đóng bài sớm vẫn để người đang làm được làm nốt, nên đáp án
    chỉ được mở ra khi người cuối cùng đã nộp."""
    if state_of(assignment) != "closed":
        return False
    longest = timedelta(minutes=assignment.duration_minutes + MAX_EXTRA)
    if now() > aware(assignment.closes_at) + longest:
        return True
    working = select(Attempt.id).where(Attempt.assignment_id == assignment.id, Attempt.submitted_at.is_(None)).limit(1)
    return object_session(assignment).scalar(working) is None


def details_visible(assignment: Assignment) -> bool:
    if assignment.show_result == "after_submit":
        return True
    return assignment.show_result == "after_close" and finished(assignment)


def details_visible_sql():
    """Cùng điều kiện với details_visible, viết cho câu truy vấn có phân trang."""
    other = aliased(Attempt)
    working = select(other.id).where(other.assignment_id == Assignment.id, other.submitted_at.is_(None)).exists()
    return or_(
        Assignment.show_result == "after_submit",
        and_(Assignment.show_result == "after_close", Assignment.closes_at <= now(), ~working),
    )


def published_at(attempt: Attempt) -> datetime | None:
    """Lúc sinh viên bắt đầu xem được điểm; None khi bài chưa chấm xong."""
    if attempt.scored_at is None:
        return None
    moment = aware(attempt.scored_at)
    if attempt.assignment.show_result == "after_close":
        moment = max(moment, aware(attempt.assignment.closes_at))
    return moment


def appeal_until(attempt: Attempt) -> datetime | None:
    """Hạn gửi phúc khảo; None khi bài không nhận phúc khảo hoặc chưa có điểm."""
    published = published_at(attempt)
    if published is None or not attempt.assignment.appeal_days:
        return None
    return published + timedelta(days=attempt.assignment.appeal_days)


def lock_attempt(db: Session, attempt: Attempt) -> Attempt:
    """Khoá dòng bài làm tới hết giao dịch rồi đọc lại, để hai yêu cầu cùng lúc (nộp, lưu, tự nộp) không giẫm nhau."""
    db.flush()
    db.execute(
        select(Attempt).where(Attempt.id == attempt.id).with_for_update(of=Attempt).execution_options(populate_existing=True)
    ).scalar_one()
    return attempt


def deadline_of(assignment: Assignment, started: datetime, extra_minutes: int = 0) -> datetime:
    planned = min(started + timedelta(minutes=assignment.duration_minutes), aware(assignment.closes_at))
    return planned + timedelta(minutes=extra_minutes)


def open_attempts(db: Session, assignment: Assignment) -> list[Attempt]:
    """Các bài đang làm, đã khoá để ghi."""
    return list(
        db.scalars(
            select(Attempt)
            .where(Attempt.assignment_id == assignment.id, Attempt.submitted_at.is_(None))
            .with_for_update(of=Attempt)
        )
    )


def lengthen(db: Session, assignment: Assignment) -> int:
    """Sau khi giảng viên dời giờ đóng hoặc tăng thời lượng: người đang làm cũng được thêm giờ.
    Chỉ kéo dài, không rút ngắn thời gian của người đã bắt đầu."""
    longer = 0
    for attempt in open_attempts(db, assignment):
        deadline = deadline_of(assignment, aware(attempt.started_at), attempt.extra_minutes)
        if deadline > aware(attempt.deadline_at):
            attempt.deadline_at = deadline
            longer += 1
    return longer


def new_attempt(assignment: Assignment, student_id: int) -> Attempt:
    started = now()
    order = [item.question_id for item in assignment.exam.items]
    if assignment.shuffle_questions:
        random.shuffle(order)
    choice_order: dict[str, list[int]] = {}
    for item in assignment.exam.items:
        ids = [choice.id for choice in item.question.choices]
        if assignment.shuffle_choices and not fixed_order([choice.content for choice in item.question.choices]):
            random.shuffle(ids)
        choice_order[str(item.question_id)] = ids
    return Attempt(
        assignment_id=assignment.id,
        student_id=student_id,
        started_at=started,
        deadline_at=deadline_of(assignment, started),
        question_order=order,
        choice_order=choice_order,
    )


def is_correct(answer: Answer, item: ExamQuestion) -> bool:
    correct = {choice.id for choice in item.question.choices if choice.is_correct}
    return set(answer.choice_ids or []) == correct


def recompute(attempt: Attempt) -> None:
    graded = [answer.points for answer in attempt.answers if answer.points is not None]
    attempt.score = sum(graded, Decimal(0)) if attempt.submitted_at else None
    if attempt.submitted_at is None or pending_count(attempt):
        attempt.scored_at = None
    elif attempt.scored_at is None:
        attempt.scored_at = now()


def student_score(attempt: Attempt) -> tuple[Decimal | None, int]:
    """Điểm sinh viên được thấy: chỉ tính phần đã chấm xong, kèm số câu còn chờ."""
    if attempt.submitted_at is None:
        return None, 0
    done = [a.points for a in attempt.answers if a.grade_status in REVIEWED and a.points is not None]
    pending = sum(a.grade_status not in REVIEWED for a in attempt.answers)
    return sum(done, Decimal(0)), pending


def pending_count(attempt: Attempt) -> int:
    return sum(answer.grade_status in ("waiting_ai", "needs_review") for answer in attempt.answers)


def finalize(db: Session, attempt: Attempt, automatic: bool = False) -> None:
    if attempt.submitted_at is not None:
        return
    current = now()
    attempt.submitted_at = min(current, aware(attempt.deadline_at)) if automatic else current
    attempt.auto_submitted = automatic
    items = exam_items(attempt)
    answers = {answer.question_id: answer for answer in attempt.answers}
    use_ai = ai.enabled()
    for question_id, item in items.items():
        answer = answers.get(question_id)
        if answer is None:
            answer = Answer(attempt_id=attempt.id, question_id=question_id, choice_ids=[], text="")
            attempt.answers.append(answer)
        if item.question.kind == "essay":
            if not (answer.text or "").strip():
                answer.points = Decimal(0)
                answer.grade_status = "reviewed"
                answer.feedback = "Không có bài làm."
            else:
                answer.points = None
                answer.grade_status = "waiting_ai" if use_ai else "needs_review"
        else:
            answer.points = item.points if is_correct(answer, item) else Decimal(0)
            answer.grade_status = "auto"
    recompute(attempt)
    db.flush()
    hub.publish(attempt.assignment_id, {"type": "attempt", "student_id": attempt.student_id})


def is_overdue(attempt: Attempt) -> bool:
    return attempt.submitted_at is None and now() > aware(attempt.deadline_at) + GRACE


def expire_if_needed(db: Session, attempt: Attempt) -> bool:
    if is_overdue(attempt) and is_overdue(lock_attempt(db, attempt)):
        finalize(db, attempt, automatic=True)
        db.commit()
        return True
    return False


def expire_overdue(db: Session) -> int:
    overdue = db.scalars(
        select(Attempt)
        .where(Attempt.submitted_at.is_(None), Attempt.deadline_at < now() - GRACE)
        .order_by(Attempt.deadline_at)
        .limit(100)
        .with_for_update(of=Attempt, skip_locked=True)
    ).all()
    for attempt in overdue:
        finalize(db, attempt, automatic=True)
    db.commit()
    return len(overdue)


def regrade_question(db: Session, question: Question) -> int:
    """Đổi đáp án của câu trắc nghiệm đã có người làm: chấm lại mọi bài đã nộp, trả về số bài đổi điểm.

    Câu giảng viên đã sửa điểm tay (qua phúc khảo) được giữ nguyên.
    """
    correct = {choice.id for choice in question.choices if choice.is_correct}
    rows = db.execute(
        select(Answer, Attempt, ExamQuestion.points)
        .join(Attempt, Attempt.id == Answer.attempt_id)
        .join(Assignment, Assignment.id == Attempt.assignment_id)
        .join(
            ExamQuestion,
            (ExamQuestion.exam_id == Assignment.exam_id) & (ExamQuestion.question_id == Answer.question_id),
        )
        .where(
            Answer.question_id == question.id, Answer.grade_status == "auto", Attempt.submitted_at.is_not(None)
        )
        .with_for_update(of=Attempt)
    ).all()
    changed: list[Attempt] = []
    for answer, attempt, points in rows:
        earned = points if set(answer.choice_ids or []) == correct else Decimal(0)
        if answer.points != earned:
            answer.points = earned
            changed.append(attempt)
    db.flush()
    if changed:
        rows = db.execute(
            select(Answer.attempt_id, func.sum(Answer.points))
            .where(Answer.attempt_id.in_([attempt.id for attempt in changed]))
            .group_by(Answer.attempt_id)
        )
        totals = {attempt_id: total for attempt_id, total in rows}
        for attempt in changed:
            attempt.score = Decimal(totals.get(attempt.id) or 0)
    return len(changed)
