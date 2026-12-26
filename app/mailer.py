"""Gửi thư qua SMTP. Không bật thì các chức năng cần thư tự ẩn đi.

Địa chỉ trong thư lấy từ PUBLIC_URL, không lấy từ header Host: kẻ xấu có thể gửi Host giả
để thư đặt lại mật khẩu dẫn người dùng tới trang của họ.
"""

import logging
import os
import smtplib
import ssl
from concurrent.futures import ThreadPoolExecutor
from email.message import EmailMessage

log = logging.getLogger("exam.mail")
_sender = ThreadPoolExecutor(max_workers=1, thread_name_prefix="exam-mail")


def enabled() -> bool:
    return bool(os.environ.get("SMTP_HOST") and os.environ.get("MAIL_FROM"))


def public_url() -> str:
    return os.environ.get("PUBLIC_URL", "http://127.0.0.1:8000").rstrip("/")


def deliver(message: EmailMessage) -> None:
    host, port = os.environ["SMTP_HOST"], int(os.environ.get("SMTP_PORT", "587"))
    context = ssl.create_default_context()
    try:
        if port == 465:
            server = smtplib.SMTP_SSL(host, port, timeout=15, context=context)
        else:
            server = smtplib.SMTP(host, port, timeout=15)
        with server:
            if port != 465:
                server.starttls(context=context)
            if os.environ.get("SMTP_USER"):
                server.login(os.environ["SMTP_USER"], os.environ.get("SMTP_PASSWORD", ""))
            server.send_message(message)
    except (OSError, smtplib.SMTPException) as error:
        log.error("Không gửi được thư: %s", type(error).__name__)


def send(to: str, subject: str, body: str) -> None:
    """Xếp thư vào hàng gửi rồi trả về ngay, nên thời gian phản hồi không lộ email có tồn tại hay không."""
    message = EmailMessage()
    message["From"], message["To"], message["Subject"] = os.environ["MAIL_FROM"], to, subject
    message.set_content(body)
    _sender.submit(deliver, message)
