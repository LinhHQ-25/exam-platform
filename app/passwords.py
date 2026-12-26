"""Chặn mật khẩu dễ đoán.

Theo NIST SP 800-63B và OWASP ASVS: đòi đủ dài và không nằm trong danh sách phổ biến,
không bắt phải có ký tự đặc biệt hay đổi định kỳ, vì hai yêu cầu đó khiến người dùng đặt mật khẩu dễ đoán hơn.
"""

from functools import lru_cache
from pathlib import Path

from app.api import FieldError, InvalidInput

LIST = Path(__file__).resolve().parent / "data" / "mat-khau-pho-bien.txt"


@lru_cache
def common() -> frozenset[str]:
    # Nguồn: SecLists (MIT), lấy các mục dài từ 8 ký tự.
    return frozenset(LIST.read_text(encoding="utf-8").split())


def check(password: str, email: str, field: str) -> None:
    value = password.strip().lower()
    account = email.lower()
    name = account.partition("@")[0]
    if value in common() or len(set(value)) < 4:
        message = "Mật khẩu này quá phổ biến, rất dễ bị dò ra. Hãy chọn mật khẩu khác."
    elif value == account or (len(name) >= 4 and value.startswith(name) and len(value) - len(name) <= 4):
        message = "Mật khẩu không nên lấy từ địa chỉ email."
    else:
        return
    raise InvalidInput(message, [FieldError(field=field, message=message)])
