"""Mã sáu số gửi qua thư, dùng khi đăng ký, đổi email và quên mật khẩu.

Sáu chữ số chỉ có một triệu khả năng nên không dựa vào độ dài của mã: mỗi mã chỉ sống 15 phút, sai năm lần thì bỏ,
và số thư gửi tới một địa chỉ mỗi giờ cũng bị giới hạn.
"""

import hmac
import secrets
from datetime import timedelta

from fastapi import status
from sqlalchemy import delete, select
from sqlalchemy.orm import Session

from app import mailer, ratelimit
from app.api import CodedError
from app.context import client_ip
from app.models import EmailCode, User
from app.security import hash_token
from app.timeutil import aware, now

LIFETIME = timedelta(minutes=15)
MAX_TRIES = 5
LETTERS = {
    "verify": ("Mã xác nhận đăng ký", "Nhập mã này để hoàn tất đăng ký tài khoản Exam Platform:"),
    "change": ("Mã xác nhận email mới", "Nhập mã này để chuyển tài khoản Exam Platform sang địa chỉ email này:"),
    "reset": ("Mã đặt lại mật khẩu", "Nhập mã này để đặt mật khẩu mới cho tài khoản Exam Platform:"),
}


def hashed(purpose: str, user_id: int, code: str) -> str:
    return hash_token(f"ma|{purpose}|{user_id}|{code}")


def send(db: Session, user: User, purpose: str, email: str) -> bool:
    """Tạo mã mới, mã cũ cùng việc hết hiệu lực, rồi gửi thư. False khi địa chỉ này đã nhận quá nhiều thư."""
    if ratelimit.codes_by_email.wait(db, email):
        return False
    ratelimit.codes_by_email.hit(db, email)
    code = f"{secrets.randbelow(10**6):06d}"
    db.execute(delete(EmailCode).where(EmailCode.user_id == user.id, EmailCode.purpose == purpose))
    db.add(
        EmailCode(
            user_id=user.id, purpose=purpose, email=email, code_hash=hashed(purpose, user.id, code), tries=0, expires_at=now() + LIFETIME
        )
    )
    db.commit()
    subject, line = LETTERS[purpose]
    # Mã nằm ngay trong tiêu đề để đọc được từ thông báo trên điện thoại.
    mailer.send(
        email,
        f"{code} là {subject[0].lower()}{subject[1:]}",
        f"Chào {user.full_name},\n\n{line}\n\n{code}\n\nMã dùng được trong 15 phút. Không đưa mã này cho ai, kể cả người tự xưng là quản trị viên.\n"
        "Nếu bạn không yêu cầu, hãy bỏ qua thư này.\n",
        highlight=code,
    )
    return True


def wrong() -> CodedError:
    return CodedError(status.HTTP_400_BAD_REQUEST, "wrong_code", "Mã không đúng hoặc đã hết hạn. Kiểm tra lại, hoặc bấm Gửi lại mã.")


def accept(db: Session, user: User | None, purpose: str, code: str) -> str:
    """Kiểm mã rồi bỏ nó đi; trả về địa chỉ đã nhận thư. Người không tồn tại cũng nhận đúng một câu trả lời như mã sai."""
    ip = client_ip.get()
    ratelimit.code_failures.check(db, ip)
    row = None
    if user is not None:
        row = db.scalar(select(EmailCode).where(EmailCode.user_id == user.id, EmailCode.purpose == purpose).with_for_update())
    given = "".join(code.split())
    if row is None or aware(row.expires_at) <= now() or row.tries >= MAX_TRIES:
        db.rollback()
        ratelimit.code_failures.hit(db, ip)
        raise wrong()
    if not hmac.compare_digest(row.code_hash, hashed(purpose, user.id, given)):
        row.tries += 1
        db.commit()
        ratelimit.code_failures.hit(db, ip)
        raise wrong()
    email = row.email
    db.delete(row)
    db.flush()
    return email
