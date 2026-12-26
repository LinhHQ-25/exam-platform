"""Mã xác thực sáu số đổi mỗi 30 giây theo RFC 6238, dùng được với Google Authenticator, Microsoft Authenticator..."""

import base64
import hashlib
import hmac
import os
import secrets
import time
from urllib.parse import quote, urlencode

STEP = 30
DIGITS = 6
DRIFT = 1  # đồng hồ điện thoại lệch tới 30 giây vẫn dùng được
RECOVERY_CODES = 8
ALPHABET = "abcdefghjkmnpqrstuvwxyz23456789"
ISSUER = "Exam Platform"


def new_salt() -> str:
    return secrets.token_hex(32)


def secret_of(salt: str) -> bytes:
    """Khoá chung với ứng dụng tạo mã. Tính lại từ salt và SECRET_KEY nên không phải lưu ở đâu."""
    key = os.environ.get("SECRET_KEY", "").encode()
    return hmac.new(key, b"totp|" + salt.encode(), hashlib.sha256).digest()[:20]


def readable(salt: str) -> str:
    return base64.b32encode(secret_of(salt)).decode()


def link(salt: str, email: str) -> str:
    """Nội dung mã QR mà ứng dụng tạo mã đọc được."""
    label = quote(f"{ISSUER}:{email}")
    return f"otpauth://totp/{label}?{urlencode({'secret': readable(salt), 'issuer': ISSUER, 'digits': DIGITS, 'period': STEP})}"


def code_at(salt: str, step: int) -> str:
    digest = hmac.new(secret_of(salt), step.to_bytes(8, "big"), hashlib.sha1).digest()
    offset = digest[-1] & 15
    number = int.from_bytes(digest[offset : offset + 4], "big") & 0x7FFFFFFF
    return str(number % 10**DIGITS).zfill(DIGITS)


def current_step() -> int:
    return int(time.time()) // STEP


def match(salt: str, given: str, last_step: int) -> int | None:
    """Bước thời gian của mã đúng, hoặc None. Bước đã dùng rồi thì không nhận lại, kẻ nhìn trộm mã không dùng tiếp được."""
    found = None
    for step in range(current_step() - DRIFT, current_step() + DRIFT + 1):
        if hmac.compare_digest(code_at(salt, step), given) and step > last_step:
            found = step
    return found


def new_recovery_codes() -> list[str]:
    def part() -> str:
        return "".join(secrets.choice(ALPHABET) for _ in range(5))

    return [f"{part()}-{part()}" for _ in range(RECOVERY_CODES)]


def tidy(code: str) -> str:
    return "".join(code.split()).lower()
