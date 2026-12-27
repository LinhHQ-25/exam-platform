"""Bật gửi thư: hỏi địa chỉ Gmail và mật khẩu ứng dụng, thử đăng nhập, gửi thử một thư, rồi mới ghi vào .env.

    python -m app.mail_setup

Mật khẩu chỉ nằm trong tệp .env trên máy này; .env không được đưa lên GitHub.
"""

import getpass
import os
import re
import smtplib
import subprocess  # nosec B404
import sys
from pathlib import Path

ENV = Path(__file__).resolve().parent.parent / ".env"
HOSTS = {"gmail.com": "smtp.gmail.com", "outlook.com": "smtp-mail.outlook.com", "hotmail.com": "smtp-mail.outlook.com"}


def write(path: Path, values: dict[str, str], title: str = "Gửi thư") -> None:
    """Sửa đúng những dòng cần sửa, giữ nguyên phần còn lại của tệp."""
    lines = path.read_text(encoding="utf-8").splitlines() if path.exists() else []
    left = {name: f'"{value}"' if " " in value else value for name, value in values.items()}
    for index, line in enumerate(lines):
        name = line.split("=", 1)[0].strip()
        if name in left and not line.lstrip().startswith("#"):
            lines[index] = f"{name}={left.pop(name)}"
    if left:
        lines += ["", f"# {title}", *(f"{name}={value}" for name, value in left.items())]
    path.write_text("\n".join(lines) + "\n", encoding="utf-8")


def clipboard() -> str:
    """Chữ đang chép trên Windows. Chỉ đọc khi người dùng bấm Ctrl+V."""
    command = ["powershell", "-NoProfile", "-Command", "Get-Clipboard"]
    try:
        return subprocess.run(command, capture_output=True, text=True, timeout=10, check=False).stdout.strip()  # nosec B603
    except (OSError, subprocess.SubprocessError):
        return ""


def read_hidden(prompt: str) -> str:
    """Như getpass nhưng hiện một dấu * cho mỗi chữ, để biết là đã dán được."""
    try:
        import msvcrt
    except ImportError:
        return getpass.getpass(prompt)
    if not sys.stdin.isatty():
        return getpass.getpass(prompt)
    print(prompt, end="", flush=True)
    typed: list[str] = []
    while True:
        key = msvcrt.getwch()
        if key in "\r\n":
            print()
            return "".join(typed)
        if key == "\x03":
            raise KeyboardInterrupt
        if key in "\x00\xe0":  # phím mũi tên, phím chức năng: mã đi thành hai phần, bỏ cả hai
            msvcrt.getwch()
        elif key == "\b":
            if typed:
                typed.pop()
                print("\b \b", end="", flush=True)
        else:
            new = [char for char in (clipboard() if key == "\x16" else key) if char.isprintable() and not char.isspace()]
            typed += new
            print("*" * len(new), end="", flush=True)


def ask_password(address: str) -> str:
    """Hỏi tới khi giống một mật khẩu ứng dụng. Bấm Enter khi chưa nhập gì thì thôi."""
    while True:
        typed = read_hidden("Mật khẩu ứng dụng: ")
        password = "".join(char for char in typed if char.isprintable() and not char.isspace())
        if "\x16" in typed:  # cửa sổ lệnh cũ của Windows nhận Ctrl+V thành một ký tự lạ
            print("Ctrl+V không dán được ở cửa sổ này. Hãy bấm chuột phải để dán.")
        elif password and address.lower().endswith("@gmail.com") and len(password) != 16:
            print(f"Mật khẩu ứng dụng có đúng 16 chữ cái, vừa nhận được {len(password)}. Hãy dán lại.")
        else:
            return password


def main() -> int:
    if hasattr(sys.stdout, "reconfigure"):
        sys.stdout.reconfigure(encoding="utf-8")
    from dotenv import load_dotenv

    load_dotenv(ENV)
    from app import mailer
    from app.check import MAIL_HINTS

    known = os.environ.get("SMTP_USER", "")
    print("Thư xác nhận và mã quên mật khẩu sẽ gửi từ địa chỉ này.")
    address = input(f"Địa chỉ Gmail{f' [{known}]' if known else ''}: ").strip() or known
    if not re.fullmatch(r"[^\s@]+@[^\s@]+\.[^\s@]+", address):
        print("Địa chỉ email chưa đúng.")
        return 1
    print("\nMật khẩu ứng dụng lấy ở https://myaccount.google.com/apppasswords (16 chữ cái, không phải mật khẩu Gmail).")
    print("Bấm chuột phải hoặc Ctrl+V để dán, mỗi chữ hiện thành một dấu *. Đủ 16 dấu thì bấm Enter.")
    password = ask_password(address)
    if not password:
        print("Chưa nhập mật khẩu.")
        return 1
    values = {
        "SMTP_HOST": HOSTS.get(address.rsplit("@", 1)[1].lower(), os.environ.get("SMTP_HOST") or "smtp.gmail.com"),
        "SMTP_PORT": "587",
        "SMTP_USER": address,
        "SMTP_PASSWORD": password,
        "MAIL_FROM": f"Exam Platform <{address}>",
    }
    os.environ.update(values)
    print("\nĐang thử đăng nhập và gửi một thư tới chính địa chỉ này...")
    try:
        with mailer.connect() as server:
            server.send_message(mailer.compose(address, "Exam Platform gửi thư được rồi", "Từ giờ mã đăng ký và mã quên mật khẩu được gửi từ địa chỉ này.\n"))
    except (OSError, smtplib.SMTPException) as error:
        print("CHƯA ĐƯỢC:", MAIL_HINTS.get(type(error).__name__, f"lỗi {type(error).__name__}"))
        print("Tệp .env chưa bị thay đổi. Chạy lại để thử lần nữa.")
        return 1
    write(ENV, values)
    print(f"XONG. Kiểm tra hộp thư {address}. Khởi động lại web (chay.bat) để bắt đầu gửi mã.")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
