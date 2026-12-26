"""Quản trị: tài khoản, nhật ký thao tác và tình trạng hệ thống."""

from datetime import timedelta

from fastapi import APIRouter, Depends, HTTPException, Query, status
from sqlalchemy import delete, func, or_, select, text
from sqlalchemy.orm import Session, joinedload

from app import ai, audit, mailer
from app.access import not_found
from app.api import Id, Page, Paging, paginate
from app.database import get_db
from app.models import (
    Answer,
    Attempt,
    AuditLog,
    ClassMember,
    Classroom,
    Course,
    Picture,
    SecondFactor,
    TeacherRequest,
    User,
    UserSession,
)
from app.routers.auth import RESET_LIFETIME, new_reset_link
from app.schemas import AdminUserRow, LockIn, LogRow, ResetLinkOut, Role, RoleIn, SystemStatus
from app.security import close_other_sessions, require_role
from app.timeutil import now

router = APIRouter(prefix="/admin", tags=["Quản trị"])
admin_only = require_role("admin")


def grouped(db: Session, column, ids: list[int]) -> dict[int, int]:
    return {key: number for key, number in db.execute(select(column, func.count()).where(column.in_(ids)).group_by(column))}


def rows_of(db: Session, users: list[User]) -> list[AdminUserRow]:
    ids = [user.id for user in users]
    seen = dict(
        db.execute(
            select(UserSession.user_id, func.max(UserSession.last_seen_at)).where(UserSession.user_id.in_(ids)).group_by(UserSession.user_id)
        ).all()
    )
    protected = set(db.scalars(select(SecondFactor.user_id).where(SecondFactor.user_id.in_(ids), SecondFactor.confirmed_at.is_not(None))))
    teaching, attempts = grouped(db, Classroom.teacher_id, ids), grouped(db, Attempt.student_id, ids)
    return [
        AdminUserRow(
            id=user.id,
            full_name=user.full_name,
            email=user.email,
            role=user.role,
            student_code=user.student_code,
            created_at=user.created_at,
            last_seen_at=seen.get(user.id),
            locked_at=user.locked_at,
            email_verified_at=user.email_verified_at,
            waiting_code=user.must_verify,
            second_factor=user.id in protected,
            teaching=teaching.get(user.id, 0),
            attempts=attempts.get(user.id, 0),
        )
        for user in users
    ]


@router.get("/users", response_model=Page[AdminUserRow])
def list_users(
    q: str = Query(default="", max_length=200, description="Tìm theo tên, email hoặc mã số sinh viên"),
    role: Role | None = None,
    locked: bool | None = None,
    paging: Paging = Depends(),
    admin: User = Depends(admin_only),
    db: Session = Depends(get_db),
):
    query = select(User)
    if q.strip():
        words = q.strip()
        query = query.where(
            or_(
                User.full_name.icontains(words, autoescape=True),
                User.email.icontains(words, autoescape=True),
                User.student_code.icontains(words, autoescape=True),
            )
        )
    if role is not None:
        query = query.where(User.role == role)
    if locked is not None:
        query = query.where(User.locked_at.is_not(None) if locked else User.locked_at.is_(None))
    users, total = paginate(db, query.order_by(User.id.desc()), paging)
    return {"items": rows_of(db, users), "total": total}


def target(user_id: Id, admin: User = Depends(admin_only), db: Session = Depends(get_db)) -> User:
    """Tài khoản được thao tác. Quản trị viên không đụng được tới chính mình hay quản trị viên khác trên web:
    chiếm được một tài khoản quản trị thì cũng không khoá được những người còn lại."""
    user = db.get(User, user_id)
    if user is None:
        raise not_found("Không tìm thấy tài khoản")
    if user.role == "admin":
        raise HTTPException(status.HTTP_409_CONFLICT, "Tài khoản quản trị viên chỉ thay đổi được từ máy chủ.")
    return user


@router.post("/users/{user_id}/lock", response_model=AdminUserRow)
def lock(data: LockIn, user: User = Depends(target), admin: User = Depends(admin_only), db: Session = Depends(get_db)):
    """Không đăng nhập được nữa và mọi thiết bị bị đăng xuất ngay. Dữ liệu giữ nguyên."""
    if user.locked_at is not None:
        raise HTTPException(status.HTTP_409_CONFLICT, "Tài khoản này đã bị khoá.")
    user.locked_at = now()
    closed = close_other_sessions(db, user, keep=None)
    audit.record(db, admin, "account_locked", "user", user.id, reason=data.reason, sessions_closed=closed)
    db.commit()
    return rows_of(db, [user])[0]


@router.post("/users/{user_id}/unlock", response_model=AdminUserRow)
def unlock(user: User = Depends(target), admin: User = Depends(admin_only), db: Session = Depends(get_db)):
    if user.locked_at is None:
        raise HTTPException(status.HTTP_409_CONFLICT, "Tài khoản này không bị khoá.")
    if user.email.endswith("@khong-dung.invalid"):
        raise HTTPException(status.HTTP_409_CONFLICT, "Chủ tài khoản đã tự đóng tài khoản này nên không mở lại được.")
    user.locked_at = None
    audit.record(db, admin, "account_unlocked", "user", user.id)
    db.commit()
    return rows_of(db, [user])[0]


@router.post("/users/{user_id}/reset-link", response_model=ResetLinkOut)
def reset_link(user: User = Depends(target), admin: User = Depends(admin_only), db: Session = Depends(get_db)):
    """Cấp đường dẫn đặt lại mật khẩu cho người quên mật khẩu khi máy chủ không gửi được thư."""
    if user.locked_at is not None:
        raise HTTPException(status.HTTP_409_CONFLICT, "Tài khoản đang bị khoá. Mở khoá trước rồi mới cấp đường dẫn.")
    link = new_reset_link(db, user)
    audit.record(db, admin, "password_reset_issued", "user", user.id)
    db.commit()
    return ResetLinkOut(link=link, expires_at=now() + RESET_LIFETIME)


@router.post("/users/{user_id}/second-factor/reset", response_model=AdminUserRow)
def reset_second_factor(user: User = Depends(target), admin: User = Depends(admin_only), db: Session = Depends(get_db)):
    """Người dùng mất điện thoại và hết mã khôi phục. Tắt xác thực hai lớp và đăng xuất mọi thiết bị."""
    removed = db.execute(delete(SecondFactor).where(SecondFactor.user_id == user.id)).rowcount
    if not removed:
        raise HTTPException(status.HTTP_409_CONFLICT, "Tài khoản này chưa bật xác thực hai lớp.")
    closed = close_other_sessions(db, user, keep=None)
    audit.record(db, admin, "second_factor_reset", "user", user.id, sessions_closed=closed)
    db.commit()
    return rows_of(db, [user])[0]


@router.post("/users/{user_id}/confirm-email", response_model=AdminUserRow)
def confirm_email(user: User = Depends(target), admin: User = Depends(admin_only), db: Session = Depends(get_db)):
    """Thư không tới nơi thì quản trị viên gặp trực tiếp người đăng ký rồi cho vào thay cho mã."""
    if not user.must_verify:
        raise HTTPException(status.HTTP_409_CONFLICT, "Tài khoản này đăng nhập được rồi, không cần xác nhận hộ.")
    user.must_verify = False
    audit.record(db, admin, "email_waived", "user", user.id)
    db.commit()
    return rows_of(db, [user])[0]


@router.post("/users/{user_id}/role", response_model=AdminUserRow)
def change_role(data: RoleIn, user: User = Depends(target), admin: User = Depends(admin_only), db: Session = Depends(get_db)):
    """Sửa vai trò chọn nhầm lúc đăng ký. Người đã có dữ liệu của vai trò cũ thì không đổi, để không ai mất lớp hay điểm."""
    if data.role == user.role:
        raise HTTPException(status.HTTP_409_CONFLICT, "Tài khoản đang có vai trò này.")
    busy = {
        "student": (Attempt.student_id, ClassMember.student_id),
        "teacher": (Classroom.teacher_id, Course.teacher_id),
    }.get(user.role, ())
    if any(db.scalar(select(func.count()).where(column == user.id)) for column in busy):
        what = "đã vào lớp hoặc đã làm bài" if user.role == "student" else "đang có học phần hoặc lớp"
        raise HTTPException(status.HTTP_409_CONFLICT, f"Người này {what} nên không đổi vai trò được.")
    audit.record(db, admin, "role_changed", "user", user.id, old=user.role, new=data.role)
    user.role = data.role
    if data.role != "student":
        user.student_code = ""
    close_other_sessions(db, user, keep=None)
    db.commit()
    return rows_of(db, [user])[0]


@router.get("/logs", response_model=Page[LogRow])
def list_logs(
    user_id: Id | None = Query(default=None, description="Việc người này làm, hoặc người khác làm với tài khoản này"),
    action: str = Query(default="", max_length=40),
    paging: Paging = Depends(),
    admin: User = Depends(admin_only),
    db: Session = Depends(get_db),
):
    query = select(AuditLog).options(joinedload(AuditLog.actor))
    if user_id is not None:
        query = query.where(or_(AuditLog.actor_id == user_id, (AuditLog.entity == "user") & (AuditLog.entity_id == user_id)))
    if action:
        query = query.where(AuditLog.action == action)
    logs, total = paginate(db, query.order_by(AuditLog.id.desc()), paging)
    subjects = {log.entity_id for log in logs if log.entity == "user" and log.entity_id is not None}
    names = dict(db.execute(select(User.id, User.full_name).where(User.id.in_(subjects))).all()) if subjects else {}
    return {
        "items": [
            LogRow(
                id=log.id,
                at=log.at,
                action=log.action,
                actor=log.actor.full_name if log.actor else None,
                actor_id=log.actor_id,
                entity=log.entity,
                entity_id=log.entity_id,
                subject=names.get(log.entity_id) if log.entity == "user" else None,
                ip=log.ip,
                detail=log.detail or {},
            )
            for log in logs
        ],
        "total": total,
    }


@router.get("/status", response_model=SystemStatus)
def system_status(admin: User = Depends(admin_only), db: Session = Depends(get_db)):
    def count(*conditions) -> int:
        return db.scalar(select(func.count()).where(*conditions)) or 0

    roles = dict(db.execute(select(User.role, func.count()).group_by(User.role)).all())
    on_postgres = db.get_bind().dialect.name == "postgresql"
    return SystemStatus(
        teachers=roles.get("teacher", 0),
        students=roles.get("student", 0),
        tutors=roles.get("tutor", 0),
        locked=count(User.locked_at.is_not(None)),
        open_requests=count(TeacherRequest.status == "open"),
        online=count(UserSession.last_seen_at > now() - timedelta(minutes=15)),
        working=count(Attempt.submitted_at.is_(None)),
        waiting_ai=count(Answer.grade_status == "waiting_ai"),
        database_bytes=db.scalar(text("SELECT pg_database_size(current_database())")) if on_postgres else None,
        picture_bytes=db.scalar(select(func.coalesce(func.sum(Picture.size), 0))) or 0,
        mail=mailer.enabled(),
        ai=ai.enabled(),
        public_address=mailer.has_public_url(),
    )
