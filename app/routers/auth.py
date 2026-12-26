import os
import secrets
from datetime import timedelta

from fastapi import APIRouter, Depends, HTTPException, Request, Response, status
from fastapi.security import OAuth2PasswordRequestForm
from sqlalchemy import delete, select
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session

from app import audit, mailer, passwords, ratelimit
from app.api import Id, Page, whole
from app.context import client_ip
from app.database import get_db
from app.models import PasswordReset, User, UserSession
from app.schemas import (
    ChangePasswordRequest,
    CurrentSession,
    ForgotPasswordRequest,
    ProfileUpdate,
    RegisterRequest,
    ResetPasswordRequest,
    SessionOut,
    TokenResponse,
    UserResponse,
)
from app.security import (
    clear_cookie,
    close_current_session,
    close_other_sessions,
    get_current_session,
    get_current_user,
    hash_password,
    hash_token,
    open_session,
    optional_session,
    set_cookie,
    verify_login,
    verify_password,
)
from app.timeutil import aware, now

router = APIRouter(prefix="/auth", tags=["Tài khoản"])
RESET_LIFETIME = timedelta(minutes=30)


@router.post("/register", response_model=UserResponse, status_code=status.HTTP_201_CREATED)
def register(data: RegisterRequest, db: Session = Depends(get_db)):
    ip = client_ip.get()
    ratelimit.register_by_ip.check(db, ip)
    ratelimit.register_by_ip.hit(db, ip)
    if data.role == "teacher":
        ratelimit.teacher_code_failures.check(db, ip)
        expected = os.environ.get("TEACHER_CODE", "")
        given = data.teacher_code or ""
        if not expected or not secrets.compare_digest(given.encode(), expected.encode()):
            ratelimit.teacher_code_failures.hit(db, ip)
            raise HTTPException(status.HTTP_403_FORBIDDEN, "Mã giảng viên không đúng")
    passwords.check(data.password, data.email, "password")

    user = User(
        full_name=" ".join(data.full_name.split()),
        email=data.email.lower(),
        password_hash=hash_password(data.password),
        role=data.role,
        student_code=(data.student_code or "").strip().upper() if data.role == "student" else "",
    )
    db.add(user)
    try:
        db.flush()
    except IntegrityError:
        db.rollback()
        raise HTTPException(status.HTTP_409_CONFLICT, "Email đã được đăng ký") from None
    audit.record(db, user, "register", "user", user.id, role=user.role)
    db.commit()
    return user


def known_address(db: Session, user: User | None, ip: str) -> bool:
    if user is None:
        return False
    return db.scalar(select(UserSession.id).where(UserSession.user_id == user.id, UserSession.ip == ip).limit(1)) is not None


@router.post("/login", response_model=TokenResponse)
def login(
    request: Request,
    response: Response,
    form: OAuth2PasswordRequestForm = Depends(),
    db: Session = Depends(get_db),
):
    email = form.username.strip().lower()
    ip = client_ip.get()
    key = f"{email}|{ip}"
    ratelimit.login_by_ip.check(db, ip)
    ratelimit.login_failures.check(db, key)
    ratelimit.login_by_ip.hit(db, ip)
    user = db.scalar(select(User).where(User.email == email))
    if ratelimit.login_account.wait(db, email) and not known_address(db, user, ip):
        # Nhiều địa chỉ cùng dò một tài khoản. Chủ tài khoản ở địa chỉ quen vẫn vào được.
        ratelimit.login_account.check(db, email)
    if not verify_login(form.password, user):
        ratelimit.login_failures.hit(db, key)
        ratelimit.login_account.hit(db, email)
        if user is not None:
            audit.record(db, user, "login_failed", "user", user.id)
            db.commit()
        raise HTTPException(status.HTTP_401_UNAUTHORIZED, "Email hoặc mật khẩu không đúng")
    if user.locked_at is not None:
        raise HTTPException(status.HTTP_403_FORBIDDEN, "Tài khoản này đang bị khoá. Liên hệ người quản trị.")
    ratelimit.login_failures.clear(db, key)
    close_current_session(db, request)
    token = open_session(db, user)
    audit.record(db, user, "login", "user", user.id)
    db.commit()
    set_cookie(response, request, token)
    return TokenResponse(access_token=token)


@router.post("/logout", status_code=status.HTTP_204_NO_CONTENT)
def logout(
    request: Request,
    response: Response,
    session: UserSession | None = Depends(optional_session),
    db: Session = Depends(get_db),
):
    if session is not None:
        db.delete(session)
        db.commit()
    clear_cookie(response, request)


@router.get("/session", response_model=CurrentSession)
def current(session: UserSession | None = Depends(optional_session)):
    """Trang web gọi khi mở, để biết đã đăng nhập chưa mà không sinh lỗi 401 với khách."""
    return CurrentSession(user=UserResponse.model_validate(session.user) if session else None)


@router.get("/me", response_model=UserResponse)
def me(user: User = Depends(get_current_user)):
    return user


@router.patch("/me", response_model=UserResponse)
def update_profile(data: ProfileUpdate, user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    changes = {}
    if data.full_name is not None:
        name = " ".join(data.full_name.split())
        if len(name) < 2:
            raise HTTPException(status.HTTP_422_UNPROCESSABLE_CONTENT, "Nhập họ và tên đầy đủ.")
        if name != user.full_name:
            changes["full_name"] = [user.full_name, name]
            user.full_name = name
    if data.student_code is not None and user.role == "student":
        code = data.student_code.strip().upper()
        if code != user.student_code:
            changes["student_code"] = [user.student_code, code]
            user.student_code = code
    if changes:
        audit.record(db, user, "profile_changed", "user", user.id, **changes)
        db.commit()
    return user


@router.post("/change-password", status_code=status.HTTP_204_NO_CONTENT)
def change_password(
    data: ChangePasswordRequest,
    session: UserSession = Depends(get_current_session),
    db: Session = Depends(get_db),
):
    user = session.user
    key = f"doi-mat-khau|{user.id}"
    ratelimit.login_failures.check(db, key)
    if not verify_password(data.current_password, user.password_hash):
        ratelimit.login_failures.hit(db, key)
        raise HTTPException(status.HTTP_400_BAD_REQUEST, "Mật khẩu hiện tại không đúng")
    passwords.check(data.new_password, user.email, "new_password")
    user.password_hash = hash_password(data.new_password)
    closed = close_other_sessions(db, user, keep=session.id)
    audit.record(db, user, "password_changed", "user", user.id, sessions_closed=closed)
    db.commit()


def new_reset_link(db: Session, user: User) -> str:
    """Tạo đường dẫn đặt lại mật khẩu; đường dẫn cũ của người này hết hiệu lực."""
    db.execute(delete(PasswordReset).where(PasswordReset.user_id == user.id))
    token = secrets.token_urlsafe(32)
    db.add(PasswordReset(user_id=user.id, token_hash=hash_token(token), expires_at=now() + RESET_LIFETIME))
    # Mã nằm sau dấu #: trình duyệt không gửi phần này lên máy chủ nên nó không lọt vào nhật ký truy cập.
    return f"{mailer.public_url()}/dat-lai-mat-khau#{token}"


@router.post("/forgot-password", status_code=status.HTTP_204_NO_CONTENT)
def forgot_password(data: ForgotPasswordRequest, db: Session = Depends(get_db)):
    """Luôn trả lời như nhau, để không ai dùng đường này dò xem email nào có tài khoản."""
    if not mailer.enabled():
        raise HTTPException(status.HTTP_409_CONFLICT, "Máy chủ chưa bật gửi thư. Liên hệ người quản trị để đặt lại mật khẩu.")
    email, ip = data.email.lower(), client_ip.get()
    ratelimit.reset_by_ip.check(db, ip)
    ratelimit.reset_by_ip.hit(db, ip)
    if ratelimit.reset_by_email.wait(db, email):
        return
    ratelimit.reset_by_email.hit(db, email)
    user = db.scalar(select(User).where(User.email == email))
    if user is None or user.locked_at is not None:
        return
    link = new_reset_link(db, user)
    audit.record(db, user, "password_reset_requested", "user", user.id)
    db.commit()
    mailer.send(
        user.email,
        "Đặt lại mật khẩu Exam Platform",
        f"Chào {user.full_name},\n\nMở đường dẫn dưới đây để đặt mật khẩu mới. Đường dẫn dùng được một lần, trong 30 phút.\n\n"
        f"{link}\n\nNếu bạn không yêu cầu, hãy bỏ qua thư này. Mật khẩu hiện tại vẫn giữ nguyên.\n",
    )


@router.post("/reset-password", status_code=status.HTTP_204_NO_CONTENT)
def reset_password(data: ResetPasswordRequest, db: Session = Depends(get_db)):
    ip = client_ip.get()
    ratelimit.reset_failures.check(db, ip)
    ticket = db.scalar(select(PasswordReset).where(PasswordReset.token_hash == hash_token(data.token)).with_for_update())
    if ticket is None or aware(ticket.expires_at) <= now():
        db.rollback()
        ratelimit.reset_failures.hit(db, ip)
        raise HTTPException(status.HTTP_409_CONFLICT, "Đường dẫn đã dùng rồi hoặc đã hết hạn. Hãy yêu cầu đường dẫn mới.")
    user = ticket.user
    passwords.check(data.new_password, user.email, "new_password")
    user.password_hash = hash_password(data.new_password)
    db.delete(ticket)
    closed = close_other_sessions(db, user, keep=None)
    audit.record(db, user, "password_reset", "user", user.id, sessions_closed=closed)
    db.commit()


@router.get("/sessions", response_model=Page[SessionOut])
def list_sessions(session: UserSession = Depends(get_current_session), db: Session = Depends(get_db)):
    rows = db.scalars(
        select(UserSession)
        .where(UserSession.user_id == session.user_id, UserSession.expires_at > now())
        .order_by(UserSession.last_seen_at.desc())
    ).all()
    return whole([
        SessionOut(
            id=row.id,
            created_at=row.created_at,
            last_seen_at=row.last_seen_at,
            user_agent=row.user_agent,
            ip=row.ip,
            current=row.id == session.id,
        )
        for row in rows
    ])


@router.delete("/sessions/{session_id}", status_code=status.HTTP_204_NO_CONTENT)
def close_session(
    session_id: Id, session: UserSession = Depends(get_current_session), db: Session = Depends(get_db)
):
    target = db.get(UserSession, session_id)
    if target is None or target.user_id != session.user_id:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "Không tìm thấy thiết bị")
    db.delete(target)
    audit.record(db, session.user, "session_closed", "user", session.user_id)
    db.commit()


@router.post("/logout-others", status_code=status.HTTP_204_NO_CONTENT)
def logout_others(session: UserSession = Depends(get_current_session), db: Session = Depends(get_db)):
    closed = close_other_sessions(db, session.user, keep=session.id)
    audit.record(db, session.user, "sessions_closed", "user", session.user_id, count=closed)
    db.commit()
