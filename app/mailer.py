"""Gửi thư qua SMTP. Không bật thì các chức năng cần thư tự ẩn đi.

Địa chỉ web trong thư lấy từ PUBLIC_URL, không lấy từ header Host: kẻ xấu có thể gửi Host giả
để thư dẫn người dùng tới trang của họ.
"""

import html
import logging
import os
import queue
import smtplib
import ssl
import threading
import time
from email.message import EmailMessage
from email.utils import formatdate, make_msgid, parseaddr

log = logging.getLogger("exam.mail")

RETRY_AFTER = (5, 30)  # máy chủ thư bận hoặc mất mạng một lúc thì thử lại, tính bằng giây
IDLE_SECONDS = 20  # không còn thư nào thì giữ kết nối thêm chừng này rồi đóng
PER_CONNECTION = 50
# Sai mật khẩu hay địa chỉ bị từ chối thì thử lại cũng vô ích.
HOPELESS = (smtplib.SMTPAuthenticationError, smtplib.SMTPRecipientsRefused, smtplib.SMTPSenderRefused, ssl.SSLCertVerificationError)


def enabled() -> bool:
    """Điền thiếu mật khẩu thì coi như chưa bật, để không ai bị kẹt ở bước chờ một lá thư không bao giờ tới."""
    ready = os.environ.get("SMTP_HOST") and os.environ.get("MAIL_FROM")
    return bool(ready and (not os.environ.get("SMTP_USER") or os.environ.get("SMTP_PASSWORD")))


def has_public_url() -> bool:
    return bool(os.environ.get("PUBLIC_URL", "").strip())


def public_url() -> str:
    return (os.environ.get("PUBLIC_URL", "").strip() or "http://127.0.0.1:8000").rstrip("/")


def connect() -> smtplib.SMTP:
    host, port = os.environ["SMTP_HOST"], int(os.environ.get("SMTP_PORT") or "587")
    context = ssl.create_default_context()
    if port == 465:
        server: smtplib.SMTP = smtplib.SMTP_SSL(host, port, timeout=15, context=context)
    else:
        server = smtplib.SMTP(host, port, timeout=15)
    try:
        if port != 465:
            server.starttls(context=context)
        if os.environ.get("SMTP_USER"):
            # Google hiện mật khẩu ứng dụng thành bốn cụm cách nhau; dán cả dấu cách vẫn dùng được.
            server.login(os.environ["SMTP_USER"], "".join(os.environ.get("SMTP_PASSWORD", "").split()))
    except BaseException:
        server.close()
        raise
    return server


class Postman:
    """Một luồng gửi lần lượt và giữ kết nối mở, nên cả lớp đăng ký cùng lúc cũng không phải đăng nhập lại từng thư."""

    def __init__(self) -> None:
        self.letters: queue.Queue[EmailMessage | None] = queue.Queue(maxsize=2000)
        self.thread: threading.Thread | None = None
        self.lock = threading.Lock()
        self.server: smtplib.SMTP | None = None
        self.sent = 0

    def put(self, letter: EmailMessage) -> None:
        with self.lock:
            if self.thread is None or not self.thread.is_alive():
                self.thread = threading.Thread(target=self.run, name="exam-mail", daemon=True)
                self.thread.start()
        try:
            self.letters.put_nowait(letter)
        except queue.Full:
            log.error("Hàng thư đã đầy, bỏ một thư")

    def finish(self, timeout: float = 10) -> None:
        """Gửi nốt những thư đang chờ khi máy chủ tắt."""
        if self.thread is not None and self.thread.is_alive():
            self.letters.put(None)
            self.thread.join(timeout)

    def hang_up(self) -> None:
        if self.server is not None:
            try:
                self.server.quit()
            except (OSError, smtplib.SMTPException):
                self.server.close()
            self.server = None

    def run(self) -> None:
        while True:
            try:
                letter = self.letters.get(timeout=IDLE_SECONDS)
            except queue.Empty:
                self.hang_up()
                continue
            if letter is None:
                self.hang_up()
                return
            self.deliver(letter)

    def deliver(self, letter: EmailMessage) -> bool:
        for pause in (0, *RETRY_AFTER):
            time.sleep(pause)
            try:
                if self.server is None:
                    self.server, self.sent = connect(), 0
                self.server.send_message(letter)
                self.sent += 1
                if self.sent >= PER_CONNECTION:
                    self.hang_up()
                return True
            except (OSError, smtplib.SMTPException) as error:
                self.hang_up()
                if isinstance(error, HOPELESS):
                    break
                log.warning("Chưa gửi được thư (%s)", type(error).__name__)
        log.error("Bỏ một thư không gửi được: kiểm tra bằng python -m app.check")
        return False


postman = Postman()


def compose(to: str, subject: str, body: str, highlight: str = "") -> EmailMessage:
    """Thư có hai bản: chữ thuần, và HTML đơn giản với `highlight` (mã xác nhận) được in to."""
    letter = EmailMessage()
    letter["From"], letter["To"], letter["Subject"] = os.environ["MAIL_FROM"], to, subject
    letter["Date"], letter["Message-ID"] = formatdate(localtime=False), make_msgid(domain=parseaddr(os.environ["MAIL_FROM"])[1].rpartition("@")[2] or "localhost")
    letter["Auto-Submitted"] = "auto-generated"  # để hộp thư của người nhận không tự trả lời
    letter.set_content(body)
    letter.add_alternative(page(body, highlight), subtype="html")
    return letter


def page(body: str, highlight: str) -> str:
    parts = []
    for block in body.strip().split("\n\n"):
        if highlight and block.strip() == highlight:
            parts.append(
                '<p style="margin:20px 0;padding:14px 0;border-radius:10px;background:#e6f2ee;color:#0e4a3f;text-align:center;'
                f'font-size:32px;font-weight:700;letter-spacing:8px">{html.escape(highlight)}</p>'
            )
        else:
            parts.append(f'<p style="margin:0 0 14px">{html.escape(block).replace(chr(10), "<br>")}</p>')
    return (
        '<!doctype html><html lang="vi"><body style="margin:0;padding:24px;background:#f3f7f5;font-family:Arial,sans-serif;'
        'font-size:16px;line-height:1.55;color:#17322c"><div style="max-width:480px;margin:0 auto;padding:28px;border-radius:14px;'
        f'background:#ffffff"><p style="margin:0 0 18px;font-weight:700;color:#0e4a3f">Exam Platform</p>{"".join(parts)}</div></body></html>'
    )


def send(to: str, subject: str, body: str, highlight: str = "") -> None:
    """Xếp thư vào hàng gửi rồi trả về ngay, nên thời gian phản hồi không lộ email có tồn tại hay không."""
    postman.put(compose(to, subject, body, highlight))
