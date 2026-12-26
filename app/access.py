"""Lấy bản ghi kèm kiểm tra quyền. Không có quyền thì trả 404 để không lộ dữ liệu của người khác."""

from fastapi import HTTPException, status
from sqlalchemy import select
from sqlalchemy.orm import Session, joinedload, lazyload

from app.models import Appeal, Assignment, Attempt, ClassMember, Course, Exam, Question, User


def not_found(message: str) -> HTTPException:
    return HTTPException(status.HTTP_404_NOT_FOUND, message)


def owned_course(course_id: int, user: User, db: Session) -> Course:
    course = db.get(Course, course_id)
    if course is None or course.teacher_id != user.id:
        raise not_found("Không tìm thấy học phần")
    return course


def owned_question(question_id: int, user: User, db: Session) -> Question:
    question = db.get(Question, question_id)
    if question is None or question.teacher_id != user.id:
        raise not_found("Không tìm thấy câu hỏi")
    return question


def owned_exam(exam_id: int, user: User, db: Session) -> Exam:
    exam = db.get(Exam, exam_id)
    if exam is None or exam.teacher_id != user.id:
        raise not_found("Không tìm thấy đề")
    return exam


# Đủ để hiện một bài giao mà chưa cần nội dung đề; câu hỏi chỉ được nạp khi thật sự dùng tới.
ASSIGNMENT_ONLY = (
    joinedload(Assignment.classroom),
    joinedload(Assignment.exam).options(joinedload(Exam.course), lazyload(Exam.items)),
)


def owned_assignment(assignment_id: int, user: User, db: Session) -> Assignment:
    assignment = db.get(Assignment, assignment_id, options=ASSIGNMENT_ONLY)
    if assignment is None or assignment.classroom.teacher_id != user.id:
        raise not_found("Không tìm thấy bài giao")
    return assignment


def student_assignment(assignment_id: int, user: User, db: Session) -> Assignment:
    assignment = db.get(Assignment, assignment_id, options=ASSIGNMENT_ONLY)
    if assignment is None or db.get(ClassMember, (assignment.class_id, user.id)) is None:
        raise not_found("Không tìm thấy bài giao")
    return assignment


def own_attempt(attempt_id: int, user: User, db: Session) -> Attempt:
    attempt = db.get(Attempt, attempt_id)
    if attempt is None or attempt.student_id != user.id:
        raise not_found("Không tìm thấy bài làm")
    return attempt


def own_attempt_locked(attempt_id: int, user: User, db: Session) -> Attempt:
    """Bài của chính sinh viên, đã khoá dòng để ghi. Không nạp sẵn câu trả lời và cảnh báo,
    vì đường lưu câu được gọi nhiều nhất trong giờ thi."""
    attempt = db.scalar(
        select(Attempt)
        .options(joinedload(Attempt.assignment), lazyload(Attempt.answers), lazyload(Attempt.events))
        .where(Attempt.id == attempt_id, Attempt.student_id == user.id)
        .with_for_update(of=Attempt)
    )
    if attempt is None:
        raise not_found("Không tìm thấy bài làm")
    return attempt


def teacher_attempt(attempt_id: int, user: User, db: Session) -> Attempt:
    attempt = db.get(Attempt, attempt_id)
    if attempt is None or attempt.assignment.classroom.teacher_id != user.id:
        raise not_found("Không tìm thấy bài làm")
    return attempt


def teacher_appeal(appeal_id: int, user: User, db: Session) -> Appeal:
    appeal = db.get(Appeal, appeal_id)
    if appeal is None or appeal.attempt.assignment.classroom.teacher_id != user.id:
        raise not_found("Không tìm thấy yêu cầu phúc khảo")
    return appeal


def own_appeal(appeal_id: int, user: User, db: Session) -> Appeal:
    appeal = db.get(Appeal, appeal_id)
    if appeal is None or appeal.attempt.student_id != user.id:
        raise not_found("Không tìm thấy yêu cầu phúc khảo")
    return appeal
