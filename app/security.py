"""Mật khẩu, phiên đăng nhập và phân quyền.

Phiên nằm trên máy chủ: token là chuỗi ngẫu nhiên 256 bit, database chỉ giữ mã băm HMAC của nó.
Nhờ vậy đăng xuất, đổi mật khẩu hay thu hồi một thiết bị có hiệu lực ngay.
Trình duyệt nhận token qua cookie HttpOnly nên mã JavaScript trên trang không đọc được;
công cụ gọi API có thể gửi cùng token đó trong header Authorization.
"""

import hashlib
import hmac
import os
import secrets
from datetime import timedelta
from urllib.parse import urlsplit

from dotenv import load_dotenv
from fastapi import Depends, HTTPException, Response, status
from fastapi.requests import HTTPConnection
from fastapi.security import OAuth2PasswordBearer
from pwdlib import PasswordHash
from sqlalchemy import delete, select
from sqlalchemy.orm import Session, joinedload

from app.context import client_ip, user_agent
from app.database import get_db
from app.models import User, UserSession
from app.timeutil import aware, now

load_dotenv()

SECRET_KEY = os.environ.get("SECRET_KEY", "")
if len(SECRET_KEY) < 32:
    raise RuntimeError("SECRET_KEY trong .env phải dài ít nhất 32 ký tự.")

IDLE_LIFETIME = timedelta(hours=12)
MAX_LIFETIME = timedelta(days=7)
TOUCH_EVERY = timedelta(minutes=1)
COOKIE = "exam_session"
SECURE_COOKIE = "__Host-exam_session"
SAFE_METHODS = {"GET", "HEAD", "OPTIONS"}

password_hasher = PasswordHash.recommended()
# Chỉ để trang /api/docs có nút đăng nhập; token thật được đọc ở session_token.
oauth2_scheme = OAuth2PasswordBearer(tokenUrl="/api/auth/login", auto_error=False)
_dummy_hash: str | None = None


def hash_password(password: str) -> str:
    return password_hasher.hash(password)


def verify_password(password: str, password_hash: str) -> bool:
    return password_hasher.verify(password, password_hash)


def verify_login(password: str, user: User | None) -> bool:
    """Email không tồn tại cũng tốn thời gian băm như thật, để không đoán được email nào đã đăng ký."""
    global _dummy_hash
    if user is not None:
        return verify_password(password, user.password_hash)
    if _dummy_hash is None:
        _dummy_hash = hash_password(secrets.token_urlsafe(16))
    verify_password(password, _dummy_hash)
    return False


def hash_token(token: str) -> str:
    return hmac.new(SECRET_KEY.encode(), token.encode(), hashlib.sha256).hexdigest()


# ---------- Phiên ----------


def open_session(db: Session, user: User) -> str:
    token = secrets.token_urlsafe(32)
    current = now()
    db.add(
        UserSession(
            user_id=user.id,
            token_hash=hash_token(token),
            created_at=current,
            last_seen_at=current,
            expires_at=current + IDLE_LIFETIME,
            user_agent=user_agent.get()[:255],
            ip=client_ip.get(),
        )
    )
    return token


def close_other_sessions(db: Session, user: User, keep: int | None) -> int:
    query = delete(UserSession).where(UserSession.user_id == user.id)
    if keep is not None:
        query = query.where(UserSession.id != keep)
    return db.execute(query).rowcount


def close_current_session(db: Session, connection: HTTPConnection) -> None:
    """Đăng nhập lại trên cùng trình duyệt thì phiên cũ hết hiệu lực, không nằm lại trên máy chủ."""
    token = connection.cookies.get(SECURE_COOKIE if is_https(connection) else COOKIE)
    if token:
        db.execute(delete(UserSession).where(UserSession.token_hash == hash_token(token)))


def purge_sessions(db: Session) -> None:
    db.execute(delete(UserSession).where(UserSession.expires_at < now()))
    db.commit()


def find_session(db: Session, token: str) -> UserSession | None:
    session = db.scalar(
        select(UserSession).options(joinedload(UserSession.user)).where(UserSession.token_hash == hash_token(token))
    )
    current = now()
    if session is None or aware(session.expires_at) <= current or session.user.locked_at is not None:
        return None
    if current - aware(session.last_seen_at) >= TOUCH_EVERY:
        # Gia hạn khi còn hoạt động, để không ai bị đăng xuất giữa giờ thi, nhưng có hạn tối đa.
        session.last_seen_at = current
        session.expires_at = min(current + IDLE_LIFETIME, aware(session.created_at) + MAX_LIFETIME)
        db.commit()
    return session


# ---------- Cookie và chống giả mạo yêu cầu ----------


def is_https(connection: HTTPConnection) -> bool:
    return connection.url.scheme in ("https", "wss")


def set_cookie(response: Response, connection: HTTPConnection, token: str) -> None:
    secure = is_https(connection)
    response.set_cookie(
        SECURE_COOKIE if secure else COOKIE,
        token,
        max_age=int(MAX_LIFETIME.total_seconds()),
        httponly=True,
        secure=secure,
        samesite="strict",
        path="/",
    )


def clear_cookie(response: Response, connection: HTTPConnection) -> None:
    secure = is_https(connection)
    response.delete_cookie(SECURE_COOKIE if secure else COOKIE, path="/", secure=secure, httponly=True, samesite="strict")


def same_origin(connection: HTTPConnection) -> bool:
    """Trình duyệt luôn gửi Origin cho yêu cầu ghi và WebSocket; khác tên máy chủ nghĩa là trang khác gọi tới."""
    origin = connection.headers.get("origin")
    if origin is None:
        return True
    return urlsplit(origin).netloc == connection.headers.get("host", "")


def session_token(connection: HTTPConnection) -> str | None:
    scheme, _, value = connection.headers.get("authorization", "").partition(" ")
    if scheme.lower() == "bearer" and value:
        return value.strip()
    token = connection.cookies.get(SECURE_COOKIE if is_https(connection) else COOKIE)
    if not token:
        return None
    method = connection.scope.get("method", "WEBSOCKET")
    if method not in SAFE_METHODS and not same_origin(connection):
        raise HTTPException(status.HTTP_403_FORBIDDEN, "Yêu cầu không đến từ trang này.")
    return token


# ---------- Dependency ----------


def optional_session(
    connection: HTTPConnection, _: str | None = Depends(oauth2_scheme), db: Session = Depends(get_db)
) -> UserSession | None:
    token = session_token(connection)
    return find_session(db, token) if token else None


def get_current_session(session: UserSession | None = Depends(optional_session)) -> UserSession:
    if session is None:
        raise HTTPException(
            status.HTTP_401_UNAUTHORIZED,
            "Phiên đăng nhập không hợp lệ hoặc đã hết hạn",
            headers={"WWW-Authenticate": "Bearer"},
        )
    return session


def get_current_user(session: UserSession = Depends(get_current_session)) -> User:
    return session.user


def require_role(*roles: str):
    def check(user: User = Depends(get_current_user)) -> User:
        if user.role not in roles:
            raise HTTPException(status.HTTP_403_FORBIDDEN, "Bạn không có quyền thực hiện thao tác này")
        return user

    return check
