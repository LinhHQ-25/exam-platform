import secrets

from fastapi import APIRouter, Depends, HTTPException, Query, status
from sqlalchemy import func, select
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session, joinedload

from app import audit, ratelimit
from app.api import Id, Page, whole
from app.database import get_db
from app.listing import member_counts
from app.models import Assignment, Attempt, ClassMember, Classroom, Course, User
from app.schemas import ClassCreate, ClassDetail, ClassSummary, ClassUpdate, JoinRequest, MemberResponse
from app.security import get_current_user, require_role
from app.timeutil import now

router = APIRouter(prefix="/classes", tags=["Lớp học"])

# Bỏ các kí tự dễ nhầm như 0/O, 1/I/L khi sinh viên gõ lại mã.
CODE_ALPHABET = "ABCDEFGHJKMNPQRSTUVWXYZ23456789"
CODE_LENGTH = 6


def new_code(db: Session) -> str:
    while True:
        code = "".join(secrets.choice(CODE_ALPHABET) for _ in range(CODE_LENGTH))
        if db.scalar(select(Classroom.id).where(Classroom.code == code)) is None:
            return code


def student_count(db: Session, class_id: Id) -> int:
    return db.scalar(select(func.count()).select_from(ClassMember).where(ClassMember.class_id == class_id)) or 0


def summary(db: Session, classroom: Classroom, viewer: User, students: int | None = None) -> ClassSummary:
    return ClassSummary(
        id=classroom.id,
        name=classroom.name,
        course_id=classroom.course_id,
        course_name=classroom.course.name if classroom.course else None,
        course_code=classroom.course.code if classroom.course else None,
        term=classroom.term,
        school_year=classroom.school_year,
        teacher_name=classroom.teacher.full_name,
        student_count=student_count(db, classroom.id) if students is None else students,
        code=classroom.code if classroom.teacher_id == viewer.id else None,
        created_at=classroom.created_at,
        archived=classroom.archived_at is not None,
    )


def submission_count(db: Session, class_id: Id) -> int:
    query = select(func.count()).select_from(Attempt).join(Assignment, Assignment.id == Attempt.assignment_id)
    return db.scalar(query.where(Assignment.class_id == class_id, Attempt.submitted_at.is_not(None))) or 0


def detail(db: Session, classroom: Classroom, viewer: User) -> ClassDetail:
    is_owner = classroom.teacher_id == viewer.id
    rows = db.execute(
        select(User, ClassMember.joined_at)
        .join(ClassMember, ClassMember.student_id == User.id)
        .where(ClassMember.class_id == classroom.id)
        .order_by(ClassMember.joined_at, User.id)
    ).all()
    members = [
        MemberResponse(
            id=student.id,
            full_name=student.full_name,
            email=student.email if is_owner else None,
            student_code=student.student_code if is_owner else None,
            joined_at=joined_at,
        )
        for student, joined_at in rows
    ]
    return ClassDetail(
        **summary(db, classroom, viewer, len(rows)).model_dump(),
        members=members,
        submission_count=submission_count(db, classroom.id) if is_owner else 0,
    )


def get_visible_class(class_id: Id, user: User, db: Session) -> Classroom:
    """Lớp mà người dùng được xem: giảng viên phụ trách hoặc sinh viên trong lớp."""
    classroom = db.get(Classroom, class_id)
    if classroom is not None:
        if classroom.teacher_id == user.id:
            return classroom
        if db.get(ClassMember, (class_id, user.id)) is not None:
            return classroom
    raise HTTPException(status.HTTP_404_NOT_FOUND, "Không tìm thấy lớp")


def get_owned_class(class_id: Id, user: User, db: Session) -> Classroom:
    classroom = db.get(Classroom, class_id)
    if classroom is None or classroom.teacher_id != user.id:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "Không tìm thấy lớp")
    return classroom


@router.get("", response_model=Page[ClassSummary])
def list_classes(user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    if user.role == "teacher":
        query = select(Classroom).where(Classroom.teacher_id == user.id)
    else:
        query = select(Classroom).join(ClassMember).where(ClassMember.student_id == user.id)
    query = query.options(joinedload(Classroom.teacher), joinedload(Classroom.course))
    classes = db.scalars(query.order_by(Classroom.created_at.desc(), Classroom.id.desc())).all()
    counts = member_counts(db, {classroom.id for classroom in classes})
    return whole([summary(db, classroom, user, counts.get(classroom.id, 0)) for classroom in classes])


def check_course(course_id: int | None, user: User, db: Session) -> None:
    if course_id is None:
        return
    course = db.get(Course, course_id)
    if course is None or course.teacher_id != user.id:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "Không tìm thấy học phần")


@router.post("", response_model=ClassDetail, status_code=status.HTTP_201_CREATED)
def create_class(data: ClassCreate, user: User = Depends(require_role("teacher")), db: Session = Depends(get_db)):
    check_course(data.course_id, user, db)
    classroom = Classroom(**data.model_dump(), teacher_id=user.id, code=new_code(db))
    db.add(classroom)
    db.commit()
    db.refresh(classroom)
    return detail(db, classroom, user)


@router.post("/join", response_model=ClassSummary)
def join_class(data: JoinRequest, user: User = Depends(require_role("student")), db: Session = Depends(get_db)):
    # Mã lớp ngắn để dễ gõ, nên phải chặn việc thử lần lượt các mã.
    ratelimit.join_failures.check(db, str(user.id))
    code = data.code.strip().upper()
    classroom = db.scalar(select(Classroom).where(Classroom.code == code))
    if classroom is None:
        ratelimit.join_failures.hit(db, str(user.id))
        raise HTTPException(status.HTTP_404_NOT_FOUND, "Không có lớp nào dùng mã này. Kiểm tra lại mã giảng viên gửi.")
    if db.get(ClassMember, (classroom.id, user.id)) is not None:
        raise HTTPException(status.HTTP_409_CONFLICT, "Bạn đã ở trong lớp này rồi.")
    if classroom.archived_at is not None:
        raise HTTPException(status.HTTP_409_CONFLICT, "Lớp này đã kết thúc nên không nhận thêm sinh viên.")
    db.add(ClassMember(class_id=classroom.id, student_id=user.id))
    try:
        db.commit()
    except IntegrityError:
        db.rollback()
        raise HTTPException(status.HTTP_409_CONFLICT, "Bạn đã ở trong lớp này rồi.") from None
    return summary(db, classroom, user)


@router.get("/{class_id}", response_model=ClassDetail)
def get_class(class_id: Id, user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    return detail(db, get_visible_class(class_id, user, db), user)


@router.patch("/{class_id}", response_model=ClassDetail)
def update_class(
    class_id: Id,
    data: ClassUpdate,
    user: User = Depends(require_role("teacher")),
    db: Session = Depends(get_db),
):
    classroom = get_owned_class(class_id, user, db)
    changes = data.model_dump(exclude_unset=True)
    archived = changes.pop("archived", None)
    if archived is not None and archived != (classroom.archived_at is not None):
        classroom.archived_at = now() if archived else None
        audit.record(db, user, "class_archived" if archived else "class_restored", "class", classroom.id, name=classroom.name)
    if "course_id" in changes:
        check_course(changes["course_id"], user, db)
    for field, value in changes.items():
        if value is None and field != "course_id":
            continue
        setattr(classroom, field, value)
    db.commit()
    db.refresh(classroom)
    return detail(db, classroom, user)


@router.post("/{class_id}/code", response_model=ClassDetail)
def regenerate_code(class_id: Id, user: User = Depends(require_role("teacher")), db: Session = Depends(get_db)):
    classroom = get_owned_class(class_id, user, db)
    classroom.code = new_code(db)
    db.commit()
    db.refresh(classroom)
    return detail(db, classroom, user)


@router.delete("/{class_id}", status_code=status.HTTP_204_NO_CONTENT)
def delete_class(
    class_id: Id,
    confirm: str = Query(default="", max_length=100, description="Tên lớp, bắt buộc khi lớp đã có bài nộp"),
    user: User = Depends(require_role("teacher")),
    db: Session = Depends(get_db),
):
    classroom = get_owned_class(class_id, user, db)
    submitted = submission_count(db, classroom.id)
    if submitted and " ".join(confirm.split()) != " ".join(classroom.name.split()):
        raise HTTPException(
            status.HTTP_409_CONFLICT, f"Lớp có {submitted} bài đã nộp sẽ bị xoá theo. Gõ đúng tên lớp để xác nhận."
        )
    audit.record(db, user, "class_deleted", "class", classroom.id, name=classroom.name, submissions=submitted)
    db.delete(classroom)
    db.commit()


@router.delete("/{class_id}/members/{student_id}", status_code=status.HTTP_204_NO_CONTENT)
def remove_member(
    class_id: Id,
    student_id: Id,
    user: User = Depends(require_role("teacher")),
    db: Session = Depends(get_db),
):
    get_owned_class(class_id, user, db)
    member = db.get(ClassMember, (class_id, student_id))
    if member is None:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "Sinh viên này không có trong lớp")
    audit.record(db, user, "member_removed", "class", class_id, student_id=student_id)
    db.delete(member)
    db.commit()


@router.post("/{class_id}/leave", status_code=status.HTTP_204_NO_CONTENT)
def leave_class(class_id: Id, user: User = Depends(require_role("student")), db: Session = Depends(get_db)):
    member = db.get(ClassMember, (class_id, user.id))
    if member is None:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "Không tìm thấy lớp")
    db.delete(member)
    db.commit()
