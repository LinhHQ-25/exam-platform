"""Gửi thư thật qua giao thức SMTP tới một máy chủ thư nhỏ chạy ngay trong bài kiểm thử."""

import email
import smtplib
import socketserver
import threading
from email import policy

import pytest

from app import check, mail_setup, mailer


class Handler(socketserver.StreamRequestHandler):
    def say(self, line: str) -> None:
        self.wfile.write(f"{line}\r\n".encode())

    def handle(self) -> None:
        box = self.server
        box.connections += 1
        self.say("220 thu")
        while line := self.rfile.readline().decode().strip():
            word = line.split()[0].upper()
            if word in ("EHLO", "HELO"):
                self.say("250 thu")
            elif word == "RCPT" and "tu-choi" in line:
                self.say("550 khong co nguoi nay")
            elif word == "DATA":
                self.say("354 gui di")
                raw = b""
                while (chunk := self.rfile.readline()) != b".\r\n":
                    raw += chunk
                if box.busy:
                    box.busy -= 1
                    self.say("451 dang ban")
                    continue
                box.letters.append(email.message_from_bytes(raw, policy=policy.default))
                box.arrived.release()
                self.say("250 da nhan")
            elif word == "QUIT":
                self.say("221 chao")
                return
            else:
                self.say("250 duoc")


@pytest.fixture
def box(monkeypatch):
    server = socketserver.ThreadingTCPServer(("127.0.0.1", 0), Handler)
    server.daemon_threads = True
    server.letters, server.busy, server.connections, server.arrived = [], 0, 0, threading.Semaphore(0)
    threading.Thread(target=server.serve_forever, daemon=True).start()
    monkeypatch.setenv("SMTP_HOST", "127.0.0.1")
    monkeypatch.setenv("MAIL_FROM", "Exam Platform <gui@example.com>")
    monkeypatch.setattr(mailer, "RETRY_AFTER", (0, 0))
    monkeypatch.setattr(mailer, "connect", lambda: smtplib.SMTP("127.0.0.1", server.server_address[1], timeout=5))
    monkeypatch.setattr(mailer, "postman", mailer.Postman())
    yield server
    mailer.postman.finish(3)
    server.shutdown()
    server.server_close()


def wait(box, count: int) -> None:
    for _ in range(count):
        assert box.arrived.acquire(timeout=5)


def test_letters_go_out_on_one_connection_with_the_code_in_view(box):
    for number in range(5):
        mailer.send(f"sv{number}@example.com", "123456 là mã xác nhận", "Chào Hồ Quang Linh,\n\nNhập mã này:\n\n123456\n\nCảm ơn <bạn>.", "123456")
    wait(box, 5)
    assert box.connections == 1 and [letter["To"] for letter in box.letters] == [f"sv{n}@example.com" for n in range(5)]
    plain, rich = box.letters[0].get_body(("plain",)).get_content(), box.letters[0].get_body(("html",)).get_content()
    assert "Hồ Quang Linh" in plain and "\n123456\n" in plain.replace("\r", "")
    assert "letter-spacing" in rich and "&lt;bạn&gt;" in rich


def test_busy_server_is_retried_and_refused_address_is_not(box):
    box.busy = 2
    mailer.send("tu-choi@example.com", "Thử", "Nội dung")
    mailer.send("sv@example.com", "Thử", "Nội dung")
    wait(box, 1)
    assert [letter["To"] for letter in box.letters] == ["sv@example.com"]


def test_mail_counts_as_off_until_the_password_is_filled(monkeypatch):
    monkeypatch.setenv("SMTP_HOST", "smtp.example.com")
    monkeypatch.setenv("MAIL_FROM", "gui@example.com")
    monkeypatch.setenv("SMTP_USER", "gui@example.com")
    monkeypatch.delenv("SMTP_PASSWORD", raising=False)
    assert mailer.enabled() is False
    monkeypatch.setenv("SMTP_PASSWORD", "abcd efgh")
    assert mailer.enabled() is True


def test_setup_writes_env_only_after_a_letter_got_through(box, monkeypatch, tmp_path, capsys):
    path = tmp_path / ".env"
    path.write_text("SECRET_KEY=giu-nguyen\n# SMTP_HOST=vi-du\nSMTP_USER=cu@gmail.com\n", encoding="utf-8")
    monkeypatch.setattr(mail_setup, "ENV", path)
    monkeypatch.setattr("builtins.input", lambda _: "moi@gmail.com")
    monkeypatch.setattr(mail_setup.getpass, "getpass", lambda _: "abcd efgh ijkl mnop")
    for name in ("SMTP_PORT", "SMTP_USER", "SMTP_PASSWORD"):
        monkeypatch.setenv(name, "")
    real = mailer.connect

    def refuse():
        raise smtplib.SMTPAuthenticationError(535, b"sai")

    monkeypatch.setattr(mailer, "connect", refuse)
    assert mail_setup.main() == 1 and "SMTP_PASSWORD" not in path.read_text(encoding="utf-8")
    monkeypatch.setattr(mailer, "connect", real)
    assert mail_setup.main() == 0
    lines = path.read_text(encoding="utf-8").splitlines()
    assert lines[:3] == ["SECRET_KEY=giu-nguyen", "# SMTP_HOST=vi-du", "SMTP_USER=moi@gmail.com"]
    assert "SMTP_PASSWORD=abcdefghijklmnop" in lines and "SMTP_HOST=smtp.gmail.com" in lines
    assert "abcd" not in capsys.readouterr().out  # mật khẩu không bao giờ hiện ra màn hình


def test_check_reports_each_part(box, capsys):
    check.main("sv@example.com")
    out = capsys.readouterr().out
    assert "Gửi thư: đã gửi tới sv@example.com" in out and box.letters[0]["To"] == "sv@example.com"


def test_setup_asks_again_until_it_looks_like_an_app_password(monkeypatch, capsys):
    from app import mail_setup

    typed = iter(["\x16", "abcd efgh", "abcd efgh ijkl mnop"])
    monkeypatch.setattr(mail_setup.getpass, "getpass", lambda _: next(typed))
    assert mail_setup.ask_password("ai-do@gmail.com") == "abcdefghijklmnop"
    shown = capsys.readouterr().out
    assert "chuột phải" in shown and "vừa nhận được 8" in shown and "abcd" not in shown


def test_pasting_the_app_password_shows_stars(monkeypatch, capsys):
    import sys
    from types import SimpleNamespace

    from app import mail_setup

    keys = iter(["\xe0", "K", "x", "\b", "\x16", "\r"])  # mũi tên, gõ nhầm rồi xoá, Ctrl+V, Enter
    monkeypatch.setitem(sys.modules, "msvcrt", SimpleNamespace(getwch=lambda: next(keys)))
    monkeypatch.setattr(sys, "stdin", SimpleNamespace(isatty=lambda: True))
    monkeypatch.setattr(mail_setup, "clipboard", lambda: "abcd efgh ijkl mnop")
    assert mail_setup.ask_password("ai-do@gmail.com") == "abcdefghijklmnop"
    shown = capsys.readouterr().out
    assert shown.endswith("*" * 16 + "\n") and "abcd" not in shown
