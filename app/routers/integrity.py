"""Đối chiếu bài làm sau khi thi: cặp bài giống nhau bất thường và người rời trang nhiều lần."""

from collections import Counter

from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy import select
from sqlalchemy.orm import Session, lazyload, selectinload

from app import audit
from app.api import Id
from app.access import owned_assignment
from app.database import get_db
from app.grading import score10, total_points
from app.integrity import MIN_ITEMS, MIN_PEOPLE, ResponseModel, Sheet, many_leaves, similar_pairs
from app.models import Assignment, Attempt, IntegrityReview, User
from app.schemas import (
    ChoiceOut,
    ComparedAnswer,
    ComparedAttempts,
    IntegrityPerson,
    IntegrityReport,
    IntegrityReviewIn,
    IntegrityVerdict,
    LeaveRow,
    SimilarPair,
)
from app.security import require_role
from app.timeutil import now

router = APIRouter(prefix="/assignments", tags=["Đối chiếu bài làm"])
teacher_only = require_role("teacher")
UNUSUAL = 0.05


def choice_items(assignment: Assignment) -> dict:
    return {item.question_id: item for item in assignment.exam.items if item.question.kind != "essay"}


def sheet_of(attempt: Attempt, items: dict) -> Sheet:
    return Sheet(
        attempt.id,
        {
            answer.question_id: tuple(sorted(answer.choice_ids or []))
            for answer in attempt.answers
            if answer.question_id in items
        },
    )


def submitted_attempts(db: Session, *conditions, people: bool = False) -> list[Attempt]:
    query = select(Attempt).where(Attempt.submitted_at.is_not(None), *conditions).order_by(Attempt.id)
    query = query.options(selectinload(Attempt.student)) if people else query.options(lazyload(Attempt.events))
    return list(db.scalars(query).all())


def response_model(assignment: Assignment, attempts: list[Attempt], others: list[Attempt], items: dict) -> ResponseModel:
    keys = {
        question_id: tuple(sorted(choice.id for choice in item.question.choices if choice.is_correct))
        for question_id, item in items.items()
    }
    options = {question_id: len(item.question.choices) for question_id, item in items.items()}
    return ResponseModel([sheet_of(attempt, items) for attempt in [*attempts, *others]], keys, options)


def person_of(attempt: Attempt, total) -> IntegrityPerson:
    return IntegrityPerson(
        attempt_id=attempt.id,
        full_name=attempt.student.full_name,
        student_code=attempt.student.student_code,
        score10=score10(attempt.score, total),
        started_at=attempt.started_at,
        submitted_at=attempt.submitted_at,
    )


def reviews_of(db: Session, assignment_id: Id) -> dict[tuple[int, int | None], IntegrityVerdict]:
    rows = db.scalars(select(IntegrityReview).where(IntegrityReview.assignment_id == assignment_id)).all()
    return {(row.first_id, row.second_id): IntegrityVerdict(verdict=row.verdict, note=row.note, at=row.at) for row in rows}


@router.get("/{assignment_id}/integrity", response_model=IntegrityReport)
def report(assignment_id: Id, user: User = Depends(teacher_only), db: Session = Depends(get_db)):
    """Chỉ là gợi ý để xem lại. Hệ thống không tự trừ điểm hay kết luận thay giảng viên."""
    assignment = owned_assignment(assignment_id, user, db)
    items = choice_items(assignment)
    attempts = submitted_attempts(db, Attempt.assignment_id == assignment.id, people=True)
    total = total_points(assignment)
    people = {attempt.id: person_of(attempt, total) for attempt in attempts}
    reviews = reviews_of(db, assignment.id)
    ready = len(items) >= MIN_ITEMS and len(attempts) >= MIN_PEOPLE
    pairs: list[SimilarPair] = []
    model = None
    if ready:
        # Lớp khác cùng đề giúp ước lượng độ khó và mức hay chọn của từng phương án chắc hơn.
        same_exam = select(Assignment.id).where(Assignment.exam_id == assignment.exam_id, Assignment.id != assignment.id)
        others = submitted_attempts(db, Attempt.assignment_id.in_(same_exam))
        model = response_model(assignment, attempts, others, items)
        for pair in similar_pairs(model, [sheet_of(attempt, items) for attempt in attempts]):
            pairs.append(
                SimilarPair(
                    first=people[pair.first],
                    second=people[pair.second],
                    level=pair.level,
                    shared=pair.shared,
                    same=pair.same,
                    same_wrong=pair.same_wrong,
                    expected=round(pair.expected, 1),
                    adjusted=pair.adjusted,
                    review=reviews.get((pair.first, pair.second)),
                )
            )
    leaves = []
    for attempt in attempts:
        moments = [(event.at, event.detail) for event in attempt.events if event.kind == "tab_hidden"]
        saved = {answer.question_id: answer.saved_at for answer in attempt.answers}
        result = many_leaves(model, sheet_of(attempt, items), moments, saved)
        if result is not None:
            leaves.append(
                LeaveRow(
                    person=people[attempt.id],
                    leaves=result.leaves,
                    away_seconds=result.away_seconds,
                    checked=result.checked,
                    right=result.right,
                    expected=round(result.expected, 1),
                    unusual=result.p_value < UNUSUAL,
                    review=reviews.get((attempt.id, None)),
                )
            )
    count = len(attempts)
    return IntegrityReport(
        ready=ready,
        submitted=count,
        items=len(items),
        min_people=MIN_PEOPLE,
        min_items=MIN_ITEMS,
        compared=count * (count - 1) // 2 if ready else 0,
        pairs=pairs,
        leaves=sorted(leaves, key=lambda row: (not row.unusual, -row.away_seconds)),
    )


def pair_in(db: Session, assignment: Assignment, first_id: Id, second_id: int | None) -> tuple[Attempt, Attempt | None]:
    ids = [first_id] if second_id is None else sorted((first_id, second_id))
    attempts = submitted_attempts(db, Attempt.assignment_id == assignment.id, Attempt.id.in_(ids), people=True)
    if len(attempts) != len(set(ids)) or (second_id is not None and first_id == second_id):
        raise HTTPException(status.HTTP_404_NOT_FOUND, "Không tìm thấy bài làm")
    return attempts[0], attempts[1] if len(attempts) == 2 else None


@router.get("/{assignment_id}/compare", response_model=ComparedAttempts)
def compare_attempts(
    assignment_id: Id, first: Id, second: Id, user: User = Depends(teacher_only), db: Session = Depends(get_db)
):
    """Hai bài đặt cạnh nhau, kèm tỉ lệ người trong lớp cũng chọn như vậy."""
    assignment = owned_assignment(assignment_id, user, db)
    a, b = pair_in(db, assignment, first, second)
    items = choice_items(assignment)
    everyone = submitted_attempts(db, Attempt.assignment_id == assignment.id)
    picked: dict[int, Counter] = {question_id: Counter() for question_id in items}
    for attempt in everyone:
        for question_id, answer in sheet_of(attempt, items).answers.items():
            picked[question_id][answer] += 1
    sheet_a, sheet_b = sheet_of(a, items).answers, sheet_of(b, items).answers
    rows = []
    for position, item in enumerate(assignment.exam.items, start=1):
        if item.question_id not in items:
            continue
        one, two = sheet_a.get(item.question_id, ()), sheet_b.get(item.question_id, ())
        key = tuple(sorted(choice.id for choice in item.question.choices if choice.is_correct))
        same = bool(one) and one == two
        rows.append(
            ComparedAnswer(
                question_id=item.question_id,
                position=position,
                content=item.question.content,
                images=item.question.images,
                choices=[ChoiceOut.model_validate(choice) for choice in item.question.choices],
                first=list(one),
                second=list(two),
                same=same,
                same_wrong=same and one != key,
                picked_share=picked[item.question_id][one] / len(everyone),
            )
        )
    total = total_points(assignment)
    return ComparedAttempts(
        first=person_of(a, total),
        second=person_of(b, total),
        review=reviews_of(db, assignment.id).get((a.id, b.id)),
        answers=rows,
    )


@router.put("/{assignment_id}/integrity/review", status_code=status.HTTP_204_NO_CONTENT)
def review(
    assignment_id: Id, data: IntegrityReviewIn, user: User = Depends(teacher_only), db: Session = Depends(get_db)
):
    """Ghi kết luận của giảng viên. Không thay đổi điểm của ai."""
    assignment = owned_assignment(assignment_id, user, db)
    a, b = pair_in(db, assignment, data.first_id, data.second_id)
    second_id = b.id if b is not None else None
    row = db.scalar(
        select(IntegrityReview).where(IntegrityReview.first_id == a.id, IntegrityReview.second_id.is_not_distinct_from(second_id))
    )
    if data.verdict is None:
        if row is not None:
            db.delete(row)
    else:
        if row is None:
            row = IntegrityReview(assignment_id=assignment.id, first_id=a.id, second_id=second_id)
            db.add(row)
        row.verdict, row.note, row.reviewer_id, row.at = data.verdict, data.note, user.id, now()
    audit.record(
        db, user, "integrity_reviewed", "assignment", assignment.id, first=a.id, second=second_id, verdict=data.verdict
    )
    db.commit()
