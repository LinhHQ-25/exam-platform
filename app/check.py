"""Kiểm tra máy chủ đã cấu hình đúng chưa: database, gửi thư, AI, địa chỉ công khai, tệp giao diện.

    python -m app.check                     kiểm tra mọi thứ, không gửi thư cho ai
    python -m app.check ten@truong.edu.vn   kiểm tra rồi gửi thử một thư tới địa chỉ này
"""

import os
import smtplib
import sys
from pathlib import Path

from sqlalchemy import text

from app import ai, mailer
from app.database import engine

ROOT = Path(__file__).resolve().parent.parent
MAIL_HINTS = {
    "SMTPAuthenticationError": "Sai SMTP_USER hoặc SMTP_PASSWORD. Với Gmail phải dùng mật khẩu ứng dụng, không phải mật khẩu đăng nhập.",
    "SMTPRecipientsRefused": "Máy chủ thư từ chối địa chỉ nhận.",
    "SMTPSenderRefused": "Máy chủ thư từ chối địa chỉ gửi. MAIL_FROM phải là địa chỉ của chính tài khoản SMTP.",
    "gaierror": "Không tìm thấy SMTP_HOST. Kiểm tra lại tên máy chủ thư.",
    "TimeoutError": "Không nối được tới SMTP_HOST. Kiểm tra SMTP_PORT (587 hoặc 465) và tường lửa.",
    "SSLCertVerificationError": "Chứng chỉ của máy chủ thư không hợp lệ. Nếu máy có phần mềm diệt virus quét thư gửi đi, hãy tắt phần quét đó.",
    "ConnectionRefusedError": "Máy chủ thư không nhận kết nối ở SMTP_PORT này.",
}

Result = tuple[bool | None, str]  # True là tốt, False là hỏng, None là chưa bật


def database() -> Result:
    with engine.connect() as connection:
        connection.execute(text("SELECT 1"))
        if engine.dialect.name == "postgresql":
            version = connection.scalar(text("SELECT version_num FROM alembic_version"))
            return True, f"kết nối được, cấu trúc bản {version}"
    return True, "kết nối được"


def pages() -> Result:
    if (ROOT / "frontend" / "dist" / "index.html").is_file():
        return True, "đã build"
    return False, "chưa có frontend/dist, chạy npm run build trong thư mục frontend"


def address() -> Result:
    if not mailer.has_public_url():
        return None, "chưa đặt PUBLIC_URL, đường dẫn trong thư sẽ trỏ về máy này"
    url = mailer.public_url()
    if not url.startswith("https://") and "127.0.0.1" not in url and "localhost" not in url:
        return None, f"{url} không phải https, trình duyệt sẽ không cho dùng camera"
    return True, url


def mail(to: str) -> Result:
    if not mailer.enabled():
        return None, "chưa đặt SMTP_HOST và MAIL_FROM. Quên mật khẩu phải nhờ quản trị viên cấp đường dẫn"
    if not to:
        return None, "đã cấu hình. Thêm địa chỉ email phía sau lệnh để gửi thử"
    message = mailer.compose(to, "Thư thử từ Exam Platform", "Nhận được thư này nghĩa là máy chủ gửi thư được.\n")
    try:
        with mailer.connect() as server:
            server.send_message(message)
    except (OSError, smtplib.SMTPException) as error:
        return False, MAIL_HINTS.get(type(error).__name__, f"gửi không được ({type(error).__name__})")
    return True, f"đã gửi tới {to}, xem cả mục thư rác"


def model() -> Result:
    if not ai.enabled():
        return None, "chưa đặt AI_PROVIDER, AI_API_KEY và AI_MODEL. Tự luận chờ giảng viên chấm tay"
    try:
        points, _ = ai.grade_essay("1 + 1 bằng mấy?", "Trả lời đúng: 1 điểm.", "2", [], "Bằng 2.", ai.Decimal(1))
    except ai.AIError as error:
        return False, str(error)
    return True, f"{ai.settings().model} chấm thử được, cho {points}/1 điểm"


def secrets() -> Result:
    code = os.environ.get("TEACHER_CODE", "")
    if not code:
        return None, "chưa đặt TEACHER_CODE. Giảng viên chỉ đăng ký được bằng cách gửi minh chứng"
    if len(code) < 10:
        return False, "TEACHER_CODE quá ngắn, nên có ít nhất 10 ký tự"
    return True, "SECRET_KEY và TEACHER_CODE đủ dài"


def main(to: str = "") -> int:
    if hasattr(sys.stdout, "reconfigure"):
        sys.stdout.reconfigure(encoding="utf-8")
    failed = 0
    for name, job in (
        ("Database", database), ("Giao diện", pages), ("Mã bí mật", secrets), ("Địa chỉ web", address), ("Gửi thư", lambda: mail(to)), ("AI", model),
    ):  # fmt: skip
        try:
            good, note = job()
        except Exception as error:
            good, note = False, f"lỗi {type(error).__name__}"
        failed += good is False
        print(f"  {'TỐT ' if good else 'HỎNG' if good is False else 'CHƯA'}  {name}: {note}")
    return 1 if failed else 0


if __name__ == "__main__":
    raise SystemExit(main(*sys.argv[1:2]))
