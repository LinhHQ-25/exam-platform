"""Giới hạn tần suất, hai tầng.

- `SharedWindow` đếm trong database, dùng cho chỗ nhạy cảm (dò mật khẩu, dò mã lớp, gọi AI). Mọi tiến trình
  thấy cùng một con số và khởi động lại máy chủ không xoá được bộ đếm.
- `LocalWindow` đếm trong bộ nhớ từng tiến trình, dùng cho giới hạn chung của mọi yêu cầu, vì hỏi database
  cho từng yêu cầu thì tự nó đã là gánh nặng khi quá tải.
"""

import hashlib
import hmac
import os
import threading
import time
from datetime import timedelta

from fastapi import HTTPException, status
from sqlalchemy import case, delete, select
from sqlalchemy.dialects import postgresql, sqlite
from sqlalchemy.orm import Session

from app.models import RateCounter
from app.timeutil import aware, now


def refuse(wait: int) -> HTTPException:
    text = f"{wait} giây" if wait < 90 else f"{round(wait / 60)} phút"
    return HTTPException(
        status.HTTP_429_TOO_MANY_REQUESTS,
        f"Bạn thao tác quá nhiều lần. Thử lại sau {text}.",
        headers={"Retry-After": str(wait)},
    )


class SharedWindow:
    """Cửa sổ cố định, bắt đầu từ lần đầu tiên. `hit` và `clear` tự commit để không mất khi yêu cầu bị từ chối."""

    def __init__(self, name: str, limit: int, seconds: int) -> None:
        self.name, self.limit, self.seconds = name, limit, seconds

    def _key(self, value: str) -> str:
        # Bảng đếm không cần biết email hay IP, chỉ cần so được hai lần có giống nhau không.
        secret = os.environ.get("SECRET_KEY", "").encode()
        return f"{self.name}:{hmac.new(secret, value.encode(), hashlib.sha256).hexdigest()[:40]}"

    def wait(self, db: Session, value: str) -> int:
        """Số giây còn phải chờ, 0 nếu chưa vượt giới hạn."""
        current = now()
        expires = db.scalar(
            select(RateCounter.expires_at).where(
                RateCounter.key == self._key(value), RateCounter.hits >= self.limit, RateCounter.expires_at > current
            )
        )
        return int((aware(expires) - current).total_seconds()) + 1 if expires else 0

    def check(self, db: Session, value: str) -> None:
        wait = self.wait(db, value)
        if wait:
            raise refuse(wait)

    def hit(self, db: Session, value: str) -> None:
        current = now()
        insert = postgresql.insert if db.get_bind().dialect.name == "postgresql" else sqlite.insert
        row = insert(RateCounter).values(
            key=self._key(value), hits=1, expires_at=current + timedelta(seconds=self.seconds)
        )
        over = RateCounter.expires_at <= current
        db.execute(
            row.on_conflict_do_update(
                index_elements=[RateCounter.key],
                set_={
                    "hits": case((over, 1), else_=RateCounter.hits + 1),
                    "expires_at": case((over, row.excluded.expires_at), else_=RateCounter.expires_at),
                },
            )
        )
        db.commit()

    def clear(self, db: Session, value: str) -> None:
        db.execute(delete(RateCounter).where(RateCounter.key == self._key(value)))
        db.commit()


def purge(db: Session) -> None:
    db.execute(delete(RateCounter).where(RateCounter.expires_at < now()))
    db.commit()


class LocalWindow:
    def __init__(self, limit: int, seconds: int) -> None:
        self.limit, self.seconds = limit, seconds
        self._hits: dict[str, int] = {}
        self._window = 0
        self._lock = threading.Lock()

    def take(self, key: str) -> int:
        """Ghi nhận một lượt; trả về số giây phải chờ nếu đã quá giới hạn."""
        current = time.monotonic()
        with self._lock:
            window = int(current // self.seconds)
            if window != self._window:
                self._window, self._hits = window, {}
            self._hits[key] = self._hits.get(key, 0) + 1
            return 0 if self._hits[key] <= self.limit else int((window + 1) * self.seconds - current) + 1

    def reset(self) -> None:
        with self._lock:
            self._hits = {}


# Cả lớp thường ra mạng bằng một địa chỉ IP của trường, nên giới hạn theo IP phải rộng;
# giới hạn chặt chỉ áp cho cặp (email, IP) và cho từng tài khoản.
login_failures = SharedWindow("dang-nhap", limit=8, seconds=15 * 60)
login_account = SharedWindow("dang-nhap-tai-khoan", limit=40, seconds=15 * 60)
login_by_ip = SharedWindow("dang-nhap-ip", limit=300, seconds=5 * 60)
register_by_ip = SharedWindow("dang-ky-ip", limit=300, seconds=60 * 60)
teacher_code_failures = SharedWindow("ma-giang-vien", limit=10, seconds=60 * 60)
reset_failures = SharedWindow("dat-lai-sai", limit=20, seconds=60 * 60)
# Thư gửi mã: không ai bị dội thư, và không ai tiêu hết số thư mỗi ngày mà nhà cung cấp cho phép.
codes_by_email = SharedWindow("ma-thu-email", limit=5, seconds=60 * 60)
codes_by_ip = SharedWindow("ma-thu-ip", limit=150, seconds=60 * 60)
code_failures = SharedWindow("ma-thu-sai", limit=100, seconds=60 * 60)
second_factor_failures = SharedWindow("ma-hai-lop", limit=10, seconds=60 * 60)
pictures = SharedWindow("tai-hinh", limit=400, seconds=60 * 60)
photos_sent = SharedWindow("anh-bai-lam", limit=150, seconds=60 * 60)  # đếm theo bài làm, gộp cả máy tính lẫn điện thoại
sample_by_ip = SharedWindow("lam-thu", limit=200, seconds=60 * 60)
join_failures = SharedWindow("ma-lop", limit=15, seconds=10 * 60)
teacher_requests = SharedWindow("xin-duyet", limit=6, seconds=24 * 60 * 60)
quick_created = SharedWindow("tao-bai-nhanh", limit=60, seconds=60 * 60)
# Cả lớp học thêm thường chung một mạng, nên chỉ chặn chặt việc gõ mã không tồn tại.
quick_joined = SharedWindow("vao-thi", limit=600, seconds=10 * 60)
quick_code_failures = SharedWindow("ma-thi", limit=60, seconds=10 * 60)
files_read = SharedWindow("doc-tep", limit=60, seconds=60 * 60)
ai_requests = SharedWindow("ai", limit=30, seconds=60 * 60)

traffic_by_session = LocalWindow(limit=int(os.environ.get("LIMIT_PER_SESSION", "600")), seconds=60)
traffic_by_ip = LocalWindow(limit=int(os.environ.get("LIMIT_PER_IP", "9000")), seconds=60)


def reset_all() -> None:
    for window in (traffic_by_session, traffic_by_ip):
        window.reset()
