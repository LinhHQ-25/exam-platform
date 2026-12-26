import os
import secrets
from datetime import timedelta

from fastapi import APIRouter, Depends, Form, HTTPException, Request, Response, status
from fastapi.security import OAuth2PasswordRequestForm
from sqlalchemy import delete, select
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session

from app import audit, email_codes, mailer, passwords, ratelimit, second_factor
from app.api import CodedError, Id, Page, whole
from app.context import client_ip
from app.database import get_db
from app.models import PasswordReset, User, UserSession
from app.schemas import (
    ChangePasswordRequest,
    CurrentSession,
    ForgotPasswordRequest,
    ProfileUpdate,
    RegisterOut,
    RegisterRequest,
    ResetByLinkRequest,
    ResetPasswordRequest,
    SessionOut,
    TokenResponse,
    UserResponse,
    VerifyEmailIn,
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


def may_send(db: Session) -> None:
    """Mỗi địa chỉ mạng chỉ yêu cầu được chừng này thư mỗi giờ."""
    ip = client_ip.get()
    ratelimit.codes_by_ip.check(db, ip)
    ratelimit.codes_by_ip.hit(db, ip)


@router.post("/register", response_model=RegisterOut, status_code=status.HTTP_201_CREATED)
def register(data: RegisterRequest, db: Session = Depends(get_db)):
    """Máy chủ có gửi thư thì `needs_code` là true: nhập mã trong thư ở /auth/verify-email rồi mới đăng nhập được."""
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

    by_mail = mailer.enabled()
    email = data.email.lower()
    if by_mail:
        may_send(db)
        ratelimit.codes_by_email.check(db, email)  # không gửi được mã nữa thì đừng ghi đè lần đăng ký trước
    # Lần đăng ký trước với email này chưa từng nhập mã thì chưa ai chứng minh được là chủ hộp thư: cho đăng ký đè lên.
    user = db.scalar(select(User).where(User.email == email, User.must_verify.is_(True)).with_for_update()) or User(email=email)
    user.full_name = " ".join(data.full_name.split())
    user.password_hash = hash_password(data.password)
    user.role = data.role
    user.student_code = (data.student_code or "").strip().upper() if data.role == "student" else ""
    user.must_verify = by_mail
    db.add(user)
    try:
        db.flush()
    except IntegrityError:
        db.rollback()
        raise HTTPException(status.HTTP_409_CONFLICT, "Email đã được đăng ký") from None
    audit.record(db, user, "register", "user", user.id, role=user.role)
    db.commit()
    if by_mail:
        email_codes.send(db, user, "verify", user.email)
    return RegisterOut(**UserResponse.model_validate(user).model_dump(), needs_code=by_mail)


@router.post("/verify-email", status_code=status.HTTP_204_NO_CONTENT)
def verify_email(data: VerifyEmailIn, db: Session = Depends(get_db)):
    """Bước cuối khi đăng ký: nhập mã vừa nhận trong thư.

    Phải kèm mật khẩu: người khác có thể đăng ký đè bằng cùng email trong lúc chủ hộp thư đang chờ mã. Không kiểm thì
    chủ hộp thư tự tay xác nhận một tài khoản mang mật khẩu của kẻ đó.
    """
    user = db.scalar(select(User).where(User.email == data.email.lower()))
    email_codes.accept(db, user, "verify", data.code)
    if not verify_password(data.password, user.password_hash):
        db.commit()  # mã đã dùng thì bỏ
        raise CodedError(status.HTTP_409_CONFLICT, "registration_replaced", "Có người vừa đăng ký lại bằng email này với mật khẩu khác. Hãy đăng ký lại.")
    user.email_verified_at, user.must_verify = now(), False
    audit.record(db, user, "email_verified", "user", user.id)
    db.commit()


@router.post("/resend-code", status_code=status.HTTP_204_NO_CONTENT)
def resend_code(data: ForgotPasswordRequest, db: Session = Depends(get_db)):
    """Gửi lại mã đăng ký. Luôn trả lời như nhau, dù email này có đang chờ xác nhận hay không."""
    need_mail()
    may_send(db)
    user = db.scalar(select(User).where(User.email == data.email.lower()))
    if user is not None and user.must_verify:
        email_codes.send(db, user, "verify", user.email)


def known_address(db: Session, user: User | None, ip: str) -> bool:
    if user is None:
        return False
    return db.scalar(select(UserSession.id).where(UserSession.user_id == user.id, UserSession.ip == ip).limit(1)) is not None


@router.post("/login", response_model=TokenResponse)
def login(
    request: Request,
    response: Response,
    form: OAuth2PasswordRequestForm = Depends(),
    otp: str = Form(default="", max_length=20, description="Mã xác thực hai lớp hoặc mã khôi phục, nếu tài khoản đã bật"),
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
        raise HTTPException(status.HTTP_403_FORBIDDEN, "Tài khoản này đang bị khoá. Liên hệ quản trị viên.")
    if user.must_verify and mailer.enabled():
        raise CodedError(status.HTTP_403_FORBIDDEN, "email_unverified", "Email chưa được xác nhận. Nhập mã trong thư đã gửi cho bạn.")
    second_factor.require(db, user, otp)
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
    db.execute(delete(PasswordReset).where(PasswordReset.user_id == user.id))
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


def need_mail() -> None:
    if not mailer.enabled():
        raise HTTPException(status.HTTP_409_CONFLICT, "Máy chủ chưa bật gửi thư. Liên hệ quản trị viên để được giúp.")


@router.post("/forgot-password", status_code=status.HTTP_204_NO_CONTENT)
def forgot_password(data: ForgotPasswordRequest, db: Session = Depends(get_db)):
    """Gửi mã đặt lại mật khẩu. Luôn trả lời như nhau, để không ai dùng đường này dò xem email nào có tài khoản."""
    need_mail()
    may_send(db)
    user = db.scalar(select(User).where(User.email == data.email.lower()))
    if user is None or user.locked_at is not None:
        return
    audit.record(db, user, "password_reset_requested", "user", user.id)
    email_codes.send(db, user, "reset", user.email)


def set_new_password(db: Session, user: User, password: str) -> None:
    passwords.check(password, user.email, "new_password")
    user.password_hash = hash_password(password)
    db.execute(delete(PasswordReset).where(PasswordReset.user_id == user.id))
    closed = close_other_sessions(db, user, keep=None)
    audit.record(db, user, "password_reset", "user", user.id, sessions_closed=closed)
    db.commit()


@router.post("/reset-password", status_code=status.HTTP_204_NO_CONTENT)
def reset_password(data: ResetPasswordRequest, db: Session = Depends(get_db)):
    """Đặt mật khẩu mới bằng mã nhận qua thư."""
    user = db.scalar(select(User).where(User.email == data.email.lower(), User.locked_at.is_(None)))
    # Mật khẩu mới không đạt thì báo trước khi dùng mã, để người dùng sửa lại mà không phải xin mã khác.
    passwords.check(data.new_password, data.email, "new_password")
    email_codes.accept(db, user, "reset", data.code)
    user.email_verified_at, user.must_verify = user.email_verified_at or now(), False
    set_new_password(db, user, data.new_password)


@router.post("/reset-by-link", status_code=status.HTTP_204_NO_CONTENT)
def reset_by_link(data: ResetByLinkRequest, db: Session = Depends(get_db)):
    """Đặt mật khẩu mới bằng đường dẫn quản trị viên cấp, dùng khi máy chủ không gửi được thư."""
    ip = client_ip.get()
    ratelimit.reset_failures.check(db, ip)
    ticket = db.scalar(select(PasswordReset).where(PasswordReset.token_hash == hash_token(data.token)).with_for_update())
    if ticket is None or aware(ticket.expires_at) <= now() or ticket.user.locked_at is not None:
        db.rollback()
        ratelimit.reset_failures.hit(db, ip)
        raise HTTPException(status.HTTP_409_CONFLICT, "Đường dẫn đã dùng rồi hoặc đã hết hạn. Hãy xin quản trị viên đường dẫn mới.")
    set_new_password(db, ticket.user, data.new_password)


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
