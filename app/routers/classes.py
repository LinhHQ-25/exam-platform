import secrets

from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy import func, select
from sqlalchemy.orm import Session

from app.database import get_db
from app.models import ClassMember, Classroom, User
from app.schemas import ClassCreate, ClassDetail, ClassSummary, ClassUpdate, JoinRequest, MemberResponse
from app.security import get_current_user, require_role

router = APIRouter(prefix="/classes", tags=["Lớp học"])

# Bỏ các kí tự dễ nhầm như 0/O, 1/I/L khi học sinh gõ lại mã.
CODE_ALPHABET = "ABCDEFGHJKMNPQRSTUVWXYZ23456789"
CODE_LENGTH = 6


def new_code(db: Session) -> str:
    while True:
        code = "".join(secrets.choice(CODE_ALPHABET) for _ in range(CODE_LENGTH))
        if db.scalar(select(Classroom.id).where(Classroom.code == code)) is None:
            return code


def student_count(db: Session, class_id: int) -> int:
    return db.scalar(select(func.count()).select_from(ClassMember).where(ClassMember.class_id == class_id)) or 0


def summary(db: Session, classroom: Classroom, viewer: User) -> ClassSummary:
    return ClassSummary(
        id=classroom.id,
        name=classroom.name,
        subject_id=classroom.subject_id,
        grade=classroom.grade,
        school_year=classroom.school_year,
        teacher_name=classroom.teacher.full_name,
        student_count=student_count(db, classroom.id),
        code=classroom.code if classroom.teacher_id == viewer.id else None,
        created_at=classroom.created_at,
    )


def detail(db: Session, classroom: Classroom, viewer: User) -> ClassDetail:
    is_owner = classroom.teacher_id == viewer.id
    members = [
        MemberResponse(
            id=member.student.id,
            full_name=member.student.full_name,
            email=member.student.email if is_owner else None,
            joined_at=member.joined_at,
        )
        for member in classroom.members
    ]
    return ClassDetail(**summary(db, classroom, viewer).model_dump(), members=members)


def get_visible_class(class_id: int, user: User, db: Session) -> Classroom:
    """Lớp mà người dùng được xem: giáo viên phụ trách hoặc học sinh trong lớp."""
    classroom = db.get(Classroom, class_id)
    if classroom is not None:
        if classroom.teacher_id == user.id:
            return classroom
        if db.get(ClassMember, (class_id, user.id)) is not None:
            return classroom
    raise HTTPException(status.HTTP_404_NOT_FOUND, "Không tìm thấy lớp")


def get_owned_class(class_id: int, user: User, db: Session) -> Classroom:
    classroom = db.get(Classroom, class_id)
    if classroom is None or classroom.teacher_id != user.id:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "Không tìm thấy lớp")
    return classroom


@router.get("", response_model=list[ClassSummary])
def list_classes(user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    if user.role == "teacher":
        query = select(Classroom).where(Classroom.teacher_id == user.id)
    else:
        query = select(Classroom).join(ClassMember).where(ClassMember.student_id == user.id)
    classes = db.scalars(query.order_by(Classroom.created_at.desc(), Classroom.id.desc())).all()
    return [summary(db, classroom, user) for classroom in classes]


@router.post("", response_model=ClassDetail, status_code=status.HTTP_201_CREATED)
def create_class(data: ClassCreate, user: User = Depends(require_role("teacher")), db: Session = Depends(get_db)):
    classroom = Classroom(**{**data.model_dump(), "name": data.name.strip()}, teacher_id=user.id, code=new_code(db))
    db.add(classroom)
    db.commit()
    db.refresh(classroom)
    return detail(db, classroom, user)


@router.post("/join", response_model=ClassSummary)
def join_class(data: JoinRequest, user: User = Depends(require_role("student")), db: Session = Depends(get_db)):
    code = data.code.strip().upper()
    classroom = db.scalar(select(Classroom).where(Classroom.code == code))
    if classroom is None:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "Không có lớp nào dùng mã này. Kiểm tra lại mã giáo viên gửi.")
    if db.get(ClassMember, (classroom.id, user.id)) is not None:
        raise HTTPException(status.HTTP_409_CONFLICT, "Bạn đã ở trong lớp này rồi.")
    db.add(ClassMember(class_id=classroom.id, student_id=user.id))
    db.commit()
    return summary(db, classroom, user)


@router.get("/{class_id}", response_model=ClassDetail)
def get_class(class_id: int, user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    return detail(db, get_visible_class(class_id, user, db), user)


@router.patch("/{class_id}", response_model=ClassDetail)
def update_class(
    class_id: int,
    data: ClassUpdate,
    user: User = Depends(require_role("teacher")),
    db: Session = Depends(get_db),
):
    classroom = get_owned_class(class_id, user, db)
    for field, value in data.model_dump(exclude_unset=True, exclude_none=True).items():
        setattr(classroom, field, value.strip() if isinstance(value, str) and field == "name" else value)
    db.commit()
    db.refresh(classroom)
    return detail(db, classroom, user)


@router.post("/{class_id}/code", response_model=ClassDetail)
def regenerate_code(class_id: int, user: User = Depends(require_role("teacher")), db: Session = Depends(get_db)):
    classroom = get_owned_class(class_id, user, db)
    classroom.code = new_code(db)
    db.commit()
    db.refresh(classroom)
    return detail(db, classroom, user)


@router.delete("/{class_id}", status_code=status.HTTP_204_NO_CONTENT)
def delete_class(class_id: int, user: User = Depends(require_role("teacher")), db: Session = Depends(get_db)):
    db.delete(get_owned_class(class_id, user, db))
    db.commit()


@router.delete("/{class_id}/members/{student_id}", status_code=status.HTTP_204_NO_CONTENT)
def remove_member(
    class_id: int,
    student_id: int,
    user: User = Depends(require_role("teacher")),
    db: Session = Depends(get_db),
):
    get_owned_class(class_id, user, db)
    member = db.get(ClassMember, (class_id, student_id))
    if member is None:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "Học sinh này không có trong lớp")
    db.delete(member)
    db.commit()


@router.post("/{class_id}/leave", status_code=status.HTTP_204_NO_CONTENT)
def leave_class(class_id: int, user: User = Depends(require_role("student")), db: Session = Depends(get_db)):
    member = db.get(ClassMember, (class_id, user.id))
    if member is None:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "Không tìm thấy lớp")
    db.delete(member)
    db.commit()
