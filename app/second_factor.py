"""Kiểm mã xác thực hai lớp khi đăng nhập và khi tắt chức năng này."""

from fastapi import status
from sqlalchemy import select
from sqlalchemy.orm import Session

from app import audit, ratelimit, totp
from app.api import CodedError
from app.models import SecondFactor, User
from app.security import hash_token


def active(db: Session, user: User) -> SecondFactor | None:
    """Khoá dòng để hai yêu cầu cùng lúc không dùng chung được một mã."""
    row = db.scalar(select(SecondFactor).where(SecondFactor.user_id == user.id).with_for_update())
    return row if row is not None and row.confirmed_at is not None else None


def accept(db: Session, user: User, factor: SecondFactor, given: str) -> bool:
    code = totp.tidy(given)
    if code.isdigit():
        step = totp.match(factor.salt, code, factor.last_step)
        if step is not None:
            factor.last_step = step
        return step is not None
    hashed = hash_token(f"khoi-phuc|{code}")
    if hashed not in factor.recovery:
        return False
    factor.recovery = [item for item in factor.recovery if item != hashed]
    audit.record(db, user, "recovery_code_used", "user", user.id, left=len(factor.recovery))
    return True


def require(db: Session, user: User, given: str) -> None:
    """Người chưa bật xác thực hai lớp thì đi qua luôn. Mã sai bị đếm theo tài khoản, dù thử từ địa chỉ nào."""
    factor = active(db, user)
    if factor is None:
        return
    if not given.strip():
        db.rollback()
        raise CodedError(status.HTTP_401_UNAUTHORIZED, "second_factor_required", "Nhập mã trong ứng dụng xác thực của bạn.")
    key = str(user.id)
    ratelimit.second_factor_failures.check(db, key)
    if accept(db, user, factor, given):
        db.flush()
        return
    db.rollback()
    ratelimit.second_factor_failures.hit(db, key)
    audit.record(db, user, "second_factor_failed", "user", user.id)
    db.commit()
    raise CodedError(status.HTTP_401_UNAUTHORIZED, "second_factor_wrong", "Mã xác thực không đúng hoặc đã dùng rồi.")
