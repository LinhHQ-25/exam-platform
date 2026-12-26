from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy import func, select
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session

from app.api import Id, Page, whole
from app.access import owned_course
from app import audit
from app.database import get_db
from app.listing import count_by, exam_count_by_course
from app.models import Assignment, Classroom, Course, CourseDocument, Exam, Question, User
from app.schemas import CourseCreate, CourseResponse, CourseUpdate
from app.security import require_role

router = APIRouter(prefix="/courses", tags=["Học phần"])
teacher_only = require_role("teacher")


def count(db: Session, model, *conditions) -> int:
    return db.scalar(select(func.count()).select_from(model).where(*conditions)) or 0


def to_responses(db: Session, courses: list[Course]) -> list[CourseResponse]:
    ids = {course.id for course in courses}
    if not ids:
        return []
    questions = count_by(db, Question.course_id, Question.course_id.in_(ids), Question.archived.is_(False))
    exams = exam_count_by_course(db, ids)
    documents = count_by(db, CourseDocument.course_id, CourseDocument.course_id.in_(ids))
    classes = count_by(db, Classroom.course_id, Classroom.course_id.in_(ids))
    return [
        CourseResponse(
            id=course.id,
            name=course.name,
            code=course.code,
            question_count=questions.get(course.id, 0),
            exam_count=exams.get(course.id, 0),
            document_count=documents.get(course.id, 0),
            class_count=classes.get(course.id, 0),
            created_at=course.created_at,
        )
        for course in courses
    ]


def to_response(db: Session, course: Course) -> CourseResponse:
    return to_responses(db, [course])[0]


def save(db: Session, course: Course) -> None:
    try:
        db.commit()
    except IntegrityError:
        db.rollback()
        raise HTTPException(status.HTTP_409_CONFLICT, "Bạn đã có học phần trùng tên này.")
    db.refresh(course)


@router.get("", response_model=Page[CourseResponse])
def list_courses(user: User = Depends(teacher_only), db: Session = Depends(get_db)):
    courses = db.scalars(select(Course).where(Course.teacher_id == user.id).order_by(Course.name)).all()
    return whole(to_responses(db, list(courses)))


@router.post("", response_model=CourseResponse, status_code=status.HTTP_201_CREATED)
def create_course(data: CourseCreate, user: User = Depends(teacher_only), db: Session = Depends(get_db)):
    course = Course(teacher_id=user.id, name=data.name.strip(), code=data.code.strip().upper())
    db.add(course)
    save(db, course)
    return to_response(db, course)


@router.get("/{course_id}", response_model=CourseResponse)
def get_course(course_id: Id, user: User = Depends(teacher_only), db: Session = Depends(get_db)):
    return to_response(db, owned_course(course_id, user, db))


@router.patch("/{course_id}", response_model=CourseResponse)
def update_course(
    course_id: Id, data: CourseUpdate, user: User = Depends(teacher_only), db: Session = Depends(get_db)
):
    course = owned_course(course_id, user, db)
    if data.name is not None:
        course.name = data.name.strip()
    if data.code is not None:
        course.code = data.code.strip().upper()
    save(db, course)
    return to_response(db, course)


@router.delete("/{course_id}", status_code=status.HTTP_204_NO_CONTENT)
def delete_course(course_id: Id, user: User = Depends(teacher_only), db: Session = Depends(get_db)):
    course = owned_course(course_id, user, db)
    used = count(db, Assignment, Assignment.exam_id.in_(select(Exam.id).where(Exam.course_id == course.id)))
    if used:
        raise HTTPException(
            status.HTTP_409_CONFLICT, "Học phần đã có đề được giao cho lớp. Xoá các bài giao trước khi xoá học phần."
        )
    audit.record(db, user, "course_deleted", "course", course.id, name=course.name)
    db.delete(course)
    db.commit()
