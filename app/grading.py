"""Nộp bài, chấm trắc nghiệm và tính điểm."""

import random
from datetime import timedelta
from decimal import ROUND_HALF_UP, Decimal

from sqlalchemy import and_, func, or_, select
from sqlalchemy.orm import Session

from app import ai
from app.models import Answer, Assignment, Attempt, ExamQuestion, Question
from app.realtime import hub
from app.timeutil import aware, now

# Cho phép lưu muộn một chút vì mạng chậm hoặc đồng hồ máy lệch.
GRACE = timedelta(seconds=30)
REVIEWED = ("auto", "reviewed")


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


def details_visible(assignment: Assignment) -> bool:
    if assignment.show_result == "after_submit":
        return True
    return assignment.show_result == "after_close" and state_of(assignment) == "closed"


def details_visible_sql():
    """Cùng điều kiện với details_visible, viết cho câu truy vấn có phân trang."""
    return or_(
        Assignment.show_result == "after_submit",
        and_(Assignment.show_result == "after_close", Assignment.closes_at <= now()),
    )


def lock_attempt(db: Session, attempt: Attempt) -> Attempt:
    """Khoá dòng bài làm tới hết giao dịch rồi đọc lại, để hai yêu cầu cùng lúc (nộp, lưu, tự nộp) không giẫm nhau."""
    db.flush()
    db.execute(
        select(Attempt).where(Attempt.id == attempt.id).with_for_update(of=Attempt).execution_options(populate_existing=True)
    ).scalar_one()
    return attempt


def new_attempt(assignment: Assignment, student_id: int) -> Attempt:
    started = now()
    deadline = min(started + timedelta(minutes=assignment.duration_minutes), aware(assignment.closes_at))
    order = [item.question_id for item in assignment.exam.items]
    if assignment.shuffle_questions:
        random.shuffle(order)
    choice_order: dict[str, list[int]] = {}
    for item in assignment.exam.items:
        ids = [choice.id for choice in item.question.choices]
        if assignment.shuffle_choices:
            random.shuffle(ids)
        choice_order[str(item.question_id)] = ids
    return Attempt(
        assignment_id=assignment.id,
        student_id=student_id,
        started_at=started,
        deadline_at=deadline,
        question_order=order,
        choice_order=choice_order,
    )


def is_correct(answer: Answer, item: ExamQuestion) -> bool:
    correct = {choice.id for choice in item.question.choices if choice.is_correct}
    return set(answer.choice_ids or []) == correct


def recompute(attempt: Attempt) -> None:
    graded = [answer.points for answer in attempt.answers if answer.points is not None]
    attempt.score = sum(graded, Decimal(0)) if attempt.submitted_at else None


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
