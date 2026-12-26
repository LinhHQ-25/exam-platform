"""Công cụ cho người quản trị máy chủ, chạy từ dòng lệnh:

    python -m app.account dat-lai ten@truong.edu.vn   in ra đường dẫn đặt lại mật khẩu, dùng một lần trong 30 phút
    python -m app.account khoa ten@truong.edu.vn      khoá tài khoản và đăng xuất mọi thiết bị, giữ nguyên dữ liệu
    python -m app.account mo-khoa ten@truong.edu.vn   mở lại tài khoản đã khoá
"""

import sys

from sqlalchemy import select
from sqlalchemy.orm import Session

from app import audit
from app.models import User
from app.routers.auth import new_reset_link
from app.security import close_other_sessions
from app.timeutil import now


def reset(db: Session, user: User) -> str:
    link = new_reset_link(db, user)
    audit.record(db, None, "password_reset_issued", "user", user.id)
    return f"Gửi đường dẫn này cho chủ tài khoản:\n{link}"


def lock(db: Session, user: User) -> str:
    user.locked_at = now()
    closed = close_other_sessions(db, user, keep=None)
    audit.record(db, None, "account_locked", "user", user.id, sessions_closed=closed)
    return f"Đã khoá tài khoản và đăng xuất {closed} thiết bị."


def unlock(db: Session, user: User) -> str:
    user.locked_at = None
    audit.record(db, None, "account_unlocked", "user", user.id)
    return "Đã mở lại tài khoản."


COMMANDS = {"dat-lai": reset, "khoa": lock, "mo-khoa": unlock}


def run(db: Session, command: str, email: str) -> str:
    user = db.scalar(select(User).where(User.email == email.strip().lower()))
    if user is None:
        return "Không có tài khoản nào dùng email này."
    message = COMMANDS[command](db, user)
    db.commit()
    return message


if __name__ == "__main__":
    from app.database import SessionLocal

    if len(sys.argv) != 3 or sys.argv[1] not in COMMANDS:
        raise SystemExit(__doc__)
    with SessionLocal() as session:
        print(run(session, *sys.argv[1:]))
