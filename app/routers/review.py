from fastapi import APIRouter, Depends
from sqlalchemy import select
from sqlalchemy.orm import Session, joinedload, lazyload

from app.api import Id, Page, whole
from app.access import not_found
from app.database import get_db
from app.grading import finished
from app.listing import exam_totals
from app.models import Assignment, ClassMember, Exam, User
from app.schemas import ChoiceOut, ReviewQuestion, ReviewSet, ReviewSetDetail
from app.security import require_role

router = APIRouter(prefix="/review", tags=["Ôn tập"])
student_only = require_role("student")


def as_set(assignment: Assignment, question_count: int) -> ReviewSet:
    return ReviewSet(
        assignment_id=assignment.id,
        title=assignment.title,
        class_name=assignment.classroom.name,
        course_name=assignment.exam.course.name,
        closed_at=assignment.closes_at,
        question_count=question_count,
    )


def open_sets(db: Session, user: User) -> list[Assignment]:
    assignments = db.scalars(
        select(Assignment)
        .join(ClassMember, ClassMember.class_id == Assignment.class_id)
        .where(ClassMember.student_id == user.id, Assignment.allow_review.is_(True))
        .options(
            joinedload(Assignment.classroom),
            joinedload(Assignment.exam).options(joinedload(Exam.course), lazyload(Exam.items)),
        )
        .order_by(Assignment.closes_at.desc())
    ).all()
    return [assignment for assignment in assignments if finished(assignment)]


@router.get("", response_model=Page[ReviewSet])
def list_sets(user: User = Depends(student_only), db: Session = Depends(get_db)):
    assignments = open_sets(db, user)
    totals = exam_totals(db, {assignment.exam_id for assignment in assignments})
    return whole([as_set(assignment, totals[assignment.exam_id].questions) for assignment in assignments])


@router.get("/{assignment_id}", response_model=ReviewSetDetail)
def get_set(assignment_id: Id, user: User = Depends(student_only), db: Session = Depends(get_db)):
    assignment = next((a for a in open_sets(db, user) if a.id == assignment_id), None)
    if assignment is None:
        raise not_found("Bài này chưa được mở để ôn tập")
    return ReviewSetDetail(
        **as_set(assignment, len(assignment.exam.items)).model_dump(),
        questions=[
            ReviewQuestion(
                id=item.question.id,
                kind=item.question.kind,
                content=item.question.content,
                images=item.question.images,
                choices=[ChoiceOut.model_validate(choice) for choice in item.question.choices],
                explanation=item.question.explanation,
            )
            for item in assignment.exam.items
        ],
    )
