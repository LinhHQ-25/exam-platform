"""Công cụ cho quản trị viên có quyền vào máy chủ, chạy từ dòng lệnh:

    python -m app.account dat-lai ten@truong.edu.vn   in ra đường dẫn đặt lại mật khẩu, dùng một lần trong 30 phút
    python -m app.account khoa ten@truong.edu.vn      khoá tài khoản và đăng xuất mọi thiết bị, giữ nguyên dữ liệu
    python -m app.account mo-khoa ten@truong.edu.vn   mở lại tài khoản đã khoá
    python -m app.account tat-hai-lop ten@truong.edu.vn
                                                      tắt xác thực hai lớp khi mất điện thoại và hết mã khôi phục
    python -m app.account quan-tri ten@truong.edu.vn "Họ và tên"
                                                      tạo tài khoản quản trị viên, in ra đường dẫn để tự đặt mật khẩu
                                                      (bỏ trống email và tên thì chương trình hỏi)
"""

import secrets
import sys

from email_validator import EmailNotValidError, validate_email
from sqlalchemy import delete, select
from sqlalchemy.orm import Session

from app import audit
from app.models import SecondFactor, User
from app.routers.auth import new_reset_link
from app.security import close_other_sessions, hash_password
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


def drop_second_factor(db: Session, user: User) -> str:
    if not db.execute(delete(SecondFactor).where(SecondFactor.user_id == user.id)).rowcount:
        return "Tài khoản này chưa bật xác thực hai lớp."
    closed = close_other_sessions(db, user, keep=None)
    audit.record(db, None, "second_factor_reset", "user", user.id, sessions_closed=closed)
    return f"Đã tắt xác thực hai lớp và đăng xuất {closed} thiết bị."


def make_admin(db: Session, email: str, full_name: str) -> str:
    """Tài khoản quản trị tách riêng, không nâng quyền một tài khoản đang dùng để dạy hay học."""
    try:
        email = validate_email(email.strip(), check_deliverability=False).normalized.lower()
    except EmailNotValidError:
        return "Email chưa đúng định dạng."
    full_name = " ".join(full_name.split())
    if len(full_name) < 2:
        return "Nhập họ và tên của quản trị viên."
    user = db.scalar(select(User).where(User.email == email))
    if user is not None and user.role != "admin":
        return "Email này đang là tài khoản giảng viên hoặc sinh viên. Dùng một email khác cho quản trị viên."
    if user is None:
        user = User(full_name=full_name, email=email, password_hash=hash_password(secrets.token_urlsafe(32)), role="admin")
        db.add(user)
        db.flush()
        audit.record(db, None, "admin_created", "user", user.id)
    message = reset(db, user).replace("Gửi đường dẫn này cho chủ tài khoản:", "Mở đường dẫn này để đặt mật khẩu cho tài khoản quản trị:")
    db.commit()
    return message


COMMANDS = {"dat-lai": reset, "khoa": lock, "mo-khoa": unlock, "tat-hai-lop": drop_second_factor}


def run(db: Session, command: str, email: str) -> str:
    user = db.scalar(select(User).where(User.email == email.strip().lower()))
    if user is None:
        return "Không có tài khoản nào dùng email này."
    message = COMMANDS[command](db, user)
    db.commit()
    return message


if __name__ == "__main__":
    from app.database import SessionLocal

    command, *rest = sys.argv[1:] or [""]
    with SessionLocal() as session:
        if command == "quan-tri" and not rest:
            print(make_admin(session, input("Email của quản trị viên: "), input("Họ và tên: ")))
        elif command == "quan-tri" and len(rest) == 2:
            print(make_admin(session, *rest))
        elif command in COMMANDS and len(rest) == 1:
            print(run(session, command, *rest))
        else:
            raise SystemExit(__doc__)
