"""Số liệu tổng hợp cho các trang danh sách, tính bằng vài câu GROUP BY thay vì hỏi từng dòng."""

from collections import defaultdict
from dataclasses import dataclass, field
from decimal import Decimal

from sqlalchemy import func, select
from sqlalchemy.orm import Session

from app.models import Answer, Appeal, Assignment, Attempt, ClassMember, Exam, ExamQuestion, Question

WAITING = ("waiting_ai", "needs_review")


def count_by(db: Session, column, *conditions) -> dict[int, int]:
    """Đếm số dòng theo từng giá trị của một cột khoá ngoại."""
    rows = db.execute(select(column, func.count()).where(*conditions).group_by(column))
    return {key: count for key, count in rows}


def member_counts(db: Session, class_ids: set[int]) -> dict[int, int]:
    return count_by(db, ClassMember.class_id, ClassMember.class_id.in_(class_ids)) if class_ids else {}


@dataclass
class ExamTotals:
    questions: int = 0
    essays: int = 0
    points: Decimal = Decimal(0)


def exam_totals(db: Session, exam_ids: set[int]) -> dict[int, ExamTotals]:
    totals: dict[int, ExamTotals] = defaultdict(ExamTotals)
    if not exam_ids:
        return totals
    rows = db.execute(
        select(
            ExamQuestion.exam_id,
            func.count(),
            func.count().filter(Question.kind == "essay"),
            func.sum(ExamQuestion.points),
        )
        .join(Question, Question.id == ExamQuestion.question_id)
        .where(ExamQuestion.exam_id.in_(exam_ids))
        .group_by(ExamQuestion.exam_id)
    )
    for exam_id, questions, essays, points in rows:
        totals[exam_id] = ExamTotals(questions, essays, Decimal(points or 0))
    return totals


@dataclass
class Progress:
    started: int = 0
    submitted: int = 0
    average: Decimal | None = None
    pending: int = 0
    appeals: int = 0


@dataclass
class TeacherFigures:
    members: dict[int, int] = field(default_factory=dict)
    exams: dict[int, ExamTotals] = field(default_factory=dict)
    progress: dict[int, Progress] = field(default_factory=dict)


def teacher_figures(db: Session, assignments: list[Assignment]) -> TeacherFigures:
    ids = {assignment.id for assignment in assignments}
    progress: dict[int, Progress] = defaultdict(Progress)
    if ids:
        rows = db.execute(
            select(
                Attempt.assignment_id,
                func.count(),
                func.count(Attempt.submitted_at),
                # Bài còn câu tự luận chưa duyệt mới có một phần điểm, tính vào sẽ kéo trung bình xuống sai.
                func.avg(Attempt.score).filter(Attempt.scored_at.is_not(None)),
            )
            .where(Attempt.assignment_id.in_(ids))
            .group_by(Attempt.assignment_id)
        )
        for assignment_id, started, submitted, average in rows:
            progress[assignment_id] = Progress(started, submitted, Decimal(str(average)) if average is not None else None)
        waiting = db.execute(
            select(Attempt.assignment_id, func.count())
            .join(Answer, Answer.attempt_id == Attempt.id)
            .where(Attempt.assignment_id.in_(ids), Attempt.submitted_at.is_not(None), Answer.grade_status.in_(WAITING))
            .group_by(Attempt.assignment_id)
        )
        for assignment_id, count in waiting:
            progress[assignment_id].pending = count
        appeals = db.execute(
            select(Attempt.assignment_id, func.count())
            .join(Appeal, Appeal.attempt_id == Attempt.id)
            .where(Attempt.assignment_id.in_(ids), Appeal.status == "open")
            .group_by(Attempt.assignment_id)
        )
        for assignment_id, count in appeals:
            progress[assignment_id].appeals = count
    return TeacherFigures(
        members=member_counts(db, {assignment.class_id for assignment in assignments}),
        exams=exam_totals(db, {assignment.exam_id for assignment in assignments}),
        progress=progress,
    )


@dataclass
class MyScore:
    points: Decimal | None
    pending: int


def student_scores(db: Session, attempt_ids: set[int]) -> dict[int, MyScore]:
    """Điểm phần đã chấm xong và số câu còn chờ của từng bài."""
    if not attempt_ids:
        return {}
    waiting = Answer.grade_status.in_(WAITING)
    rows = db.execute(
        select(Answer.attempt_id, func.sum(Answer.points).filter(~waiting), func.count().filter(waiting))
        .where(Answer.attempt_id.in_(attempt_ids))
        .group_by(Answer.attempt_id)
    )
    return {attempt_id: MyScore(Decimal(points or 0), pending) for attempt_id, points, pending in rows}


def exam_count_by_course(db: Session, course_ids: set[int]) -> dict[int, int]:
    return count_by(db, Exam.course_id, Exam.course_id.in_(course_ids)) if course_ids else {}
