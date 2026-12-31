"""Kho ôn tập: giảng viên mở câu cho ôn, sinh viên ôn ngẫu nhiên và biết đúng sai ngay. Không tính điểm."""

import random

from fastapi import APIRouter, Depends, HTTPException, Query, status
from sqlalchemy import select, update
from sqlalchemy.orm import Session
from sqlalchemy.orm.attributes import flag_modified

from app import audit, practice
from app.access import not_found, owned_course, owned_question
from app.api import Id, Page, whole
from app.database import get_db
from app.grading import fixed_order
from app.models import Question, User
from app.routers.questions import to_out, usage
from app.schemas import (
    AttemptChoice,
    PoolIn,
    PracticeAnswerIn,
    PracticeCourse,
    PracticePool,
    PracticeQuestion,
    PracticeVerdict,
    QuestionOut,
    QuestionPoolIn,
)
from app.security import require_role

router = APIRouter(tags=["Kho ôn tập"])
teacher_only = require_role("teacher")
student_only = require_role("student")


# ---------- Sinh viên ----------


def check_enrolled(db: Session, user: User, course_id: int) -> None:
    if not practice.may_practice(db, user, course_id):
        raise not_found("Bạn chưa vào lớp nào của học phần này")


def paper_question(question: Question) -> PracticeQuestion:
    choices = [AttemptChoice(id=choice.id, content=choice.content) for choice in question.choices]
    if not fixed_order([choice.content for choice in choices]):
        random.shuffle(choices)
    return PracticeQuestion(
        id=question.id,
        kind=question.kind,
        chapter=question.chapter,
        content=question.content,
        images=question.images,
        choices=choices,
    )


@router.get("/practice", response_model=Page[PracticeCourse])
def list_courses(user: User = Depends(student_only), db: Session = Depends(get_db)):
    return whole(practice.courses_for(db, user))


@router.get("/practice/{course_id}", response_model=PracticeCourse)
def get_course(course_id: Id, user: User = Depends(student_only), db: Session = Depends(get_db)):
    check_enrolled(db, user, course_id)
    found = practice.courses_for(db, user, course_id)
    if not found:
        raise not_found("Học phần này chưa có câu nào để ôn")
    return found[0]


@router.get("/practice/{course_id}/questions", response_model=Page[PracticeQuestion])
def draw_questions(
    course_id: Id,
    chapter: str | None = Query(default=None, max_length=150, description="Bỏ trống là mọi chương"),
    count: int = Query(default=10, ge=1, le=50),
    only_wrong: bool = Query(default=False, description="Chỉ lấy câu lần gần nhất làm sai"),
    user: User = Depends(student_only),
    db: Session = Depends(get_db),
):
    """Một lượt ôn: câu ngẫu nhiên, ưu tiên câu chưa ôn và câu từng sai. Không kèm đáp án."""
    check_enrolled(db, user, course_id)
    return whole([paper_question(question) for question in practice.draw(db, user, course_id, chapter, count, only_wrong)])


@router.post("/practice/{course_id}/answers", response_model=PracticeVerdict)
def answer(course_id: Id, data: PracticeAnswerIn, user: User = Depends(student_only), db: Session = Depends(get_db)):
    check_enrolled(db, user, course_id)
    question = db.scalar(
        select(Question).where(Question.id == data.question_id, Question.course_id == course_id, practice.available())
    )
    if question is None:
        raise not_found("Câu này vừa được rút khỏi kho ôn tập. Hãy sang câu tiếp theo.")
    picked = set(data.choice_ids)
    if not picked <= {choice.id for choice in question.choices}:
        raise HTTPException(status.HTTP_422_UNPROCESSABLE_CONTENT, "Đáp án không thuộc câu hỏi này")
    if question.kind == "single" and len(picked) > 1:
        raise HTTPException(status.HTTP_422_UNPROCESSABLE_CONTENT, "Câu này chỉ chọn một đáp án")
    correct = [choice.id for choice in question.choices if choice.is_correct]
    verdict = PracticeVerdict(right=picked == set(correct), correct_ids=correct, explanation=question.explanation)
    practice.remember(db, user, question.id, verdict.right)
    return verdict


# ---------- Giảng viên ----------


@router.get("/courses/{course_id}/practice", response_model=PracticePool)
def get_pool(course_id: Id, user: User = Depends(teacher_only), db: Session = Depends(get_db)):
    owned_course(course_id, user, db)
    return practice.pool_of(db, course_id)


@router.put("/courses/{course_id}/practice", response_model=PracticePool)
def set_pool(course_id: Id, data: PoolIn, user: User = Depends(teacher_only), db: Session = Depends(get_db)):
    """Mở hoặc đóng cả một chương, hoặc cả học phần nếu không ghi chương."""
    owned_course(course_id, user, db)
    conditions = [Question.course_id == course_id, practice.practicable(), Question.practice.is_not(data.open)]
    if data.chapter is not None:
        conditions.append(Question.chapter == data.chapter)
    # updated_at giữ nguyên: nội dung câu hỏi không đổi.
    changed = db.execute(
        update(Question).where(*conditions).values(practice=data.open, updated_at=Question.updated_at).execution_options(synchronize_session=False)
    ).rowcount
    if changed:
        audit.record(db, user, "practice_changed", "course", course_id, open=data.open, count=changed, chapter=data.chapter)
    db.commit()
    return practice.pool_of(db, course_id)


@router.put("/questions/{question_id}/practice", response_model=QuestionOut)
def set_question(question_id: Id, data: QuestionPoolIn, user: User = Depends(teacher_only), db: Session = Depends(get_db)):
    question = owned_question(question_id, user, db)
    if data.open and (question.kind == "essay" or question.archived):
        raise HTTPException(status.HTTP_409_CONFLICT, "Kho ôn tập chỉ nhận câu trắc nghiệm chưa lưu trữ.")
    if question.practice != data.open:
        question.practice = data.open
        flag_modified(question, "updated_at")  # ghi lại đúng giá trị cũ, nếu không cột này tự nhảy sang giờ hiện tại
        db.commit()
        db.refresh(question)
    return to_out(question, usage(db, [question.id]).get(question.id, 0))
