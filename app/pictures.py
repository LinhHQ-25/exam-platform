"""Hình trong câu hỏi: nhận diện, lưu, dùng lại và dọn hình không còn câu nào dùng.

Trình duyệt đã thu nhỏ và nén lại trước khi gửi, nên thông tin ẩn trong ảnh chụp (vị trí, tên máy) không tới được đây.
Máy chủ chỉ đọc phần đầu tệp để biết loại và kích thước, không giải nén ảnh.
"""

import hashlib
import secrets
import threading
from collections import OrderedDict
from dataclasses import dataclass
from datetime import timedelta

from sqlalchemy import Text, cast, delete, func, select
from sqlalchemy.orm import Session, undefer

from app.api import FieldError, InvalidInput
from app.models import Picture, Question, QuickTest, User
from app.timeutil import now

MAX_BYTES = 3 * 1024 * 1024
MAX_SIDE = 6000
QUOTA = 300 * 1024 * 1024  # tổng dung lượng hình của một tài khoản
UNUSED_AFTER = timedelta(days=2)
CACHE_BYTES = 48 * 1024 * 1024


@dataclass
class Shape:
    media_type: str
    width: int
    height: int


def jpeg_size(raw: bytes) -> tuple[int, int] | None:
    at = 2
    while at + 9 < len(raw):
        if raw[at] != 0xFF:
            return None
        marker = raw[at + 1]
        if marker == 0xFF:
            at += 1
            continue
        if 0xC0 <= marker <= 0xCF and marker not in (0xC4, 0xC8, 0xCC):
            return int.from_bytes(raw[at + 7 : at + 9], "big"), int.from_bytes(raw[at + 5 : at + 7], "big")
        at += 2 + int.from_bytes(raw[at + 2 : at + 4], "big")
    return None


def webp_size(raw: bytes) -> tuple[int, int] | None:
    kind = raw[12:16]
    if kind == b"VP8X" and len(raw) >= 30:
        return int.from_bytes(raw[24:27], "little") + 1, int.from_bytes(raw[27:30], "little") + 1
    if kind == b"VP8 " and len(raw) >= 30:
        return int.from_bytes(raw[26:28], "little") & 0x3FFF, int.from_bytes(raw[28:30], "little") & 0x3FFF
    if kind == b"VP8L" and len(raw) >= 25:
        bits = int.from_bytes(raw[21:25], "little")
        return (bits & 0x3FFF) + 1, ((bits >> 14) & 0x3FFF) + 1
    return None


def shape_of(raw: bytes) -> Shape | None:
    """Loại và kích thước theo những byte đầu; None nếu không phải ảnh dùng được."""
    size = media_type = None
    if raw.startswith(b"\x89PNG\r\n\x1a\n") and raw[12:16] == b"IHDR":
        media_type = "image/png"
        size = int.from_bytes(raw[16:20], "big"), int.from_bytes(raw[20:24], "big")
    elif raw.startswith(b"\xff\xd8\xff"):
        media_type, size = "image/jpeg", jpeg_size(raw)
    elif raw[:4] == b"RIFF" and raw[8:12] == b"WEBP":
        media_type, size = "image/webp", webp_size(raw)
    if not size or not all(0 < side <= MAX_SIDE for side in size):
        return None
    return Shape(media_type, *size)


def store(db: Session, owner: User, raw: bytes) -> Picture:
    """Lưu một hình. Cùng một người gửi lại đúng tệp cũ thì dùng lại hình đã có."""
    shape = shape_of(raw)
    if shape is None:
        raise InvalidInput(
            "Chỉ nhận ảnh JPG, PNG hoặc WebP, mỗi cạnh không quá 6000 điểm ảnh.",
            [FieldError(field="file", message="Tệp này không phải ảnh dùng được.")],
        )
    digest = hashlib.sha256(raw).hexdigest()
    known = db.scalar(select(Picture).where(Picture.owner_id == owner.id, Picture.digest == digest).limit(1))
    if known is not None:
        return known
    used = db.scalar(select(func.coalesce(func.sum(Picture.size), 0)).where(Picture.owner_id == owner.id)) or 0
    if used + len(raw) > QUOTA:
        raise InvalidInput("Tài khoản đã dùng hết 300 MB dành cho hình.", [FieldError(field="file", message="Hết dung lượng.")])
    picture = Picture(
        id=secrets.token_hex(16),
        owner_id=owner.id,
        media_type=shape.media_type,
        width=shape.width,
        height=shape.height,
        size=len(raw),
        digest=digest,
        created_at=now(),
        content=raw,
    )
    db.add(picture)
    db.flush()
    return picture


def check(db: Session, owner: User, wanted: list[str], already: list[str] = ()) -> list[str]:
    """Chỉ gắn được hình của chính mình, hoặc hình câu này đang có sẵn."""
    ids = list(dict.fromkeys(wanted))
    fresh = [item for item in ids if item not in already]
    if fresh:
        mine = set(db.scalars(select(Picture.id).where(Picture.id.in_(fresh), Picture.owner_id == owner.id)))
        if len(mine) != len(fresh):
            raise InvalidInput("Có hình không còn trên máy chủ. Hãy tải hình lên lại.", [FieldError(field="images", message="Hình không còn.")])
    return ids


# ---------- Đọc ----------


class Shelf:
    """Giữ hình vừa dùng trong bộ nhớ: cả lớp mở cùng một đề thì chỉ người đầu tiên phải hỏi database."""

    def __init__(self, limit: int) -> None:
        self.limit, self.size = limit, 0
        self._items: OrderedDict[str, tuple[str, bytes]] = OrderedDict()
        self._lock = threading.Lock()

    def get(self, key: str) -> tuple[str, bytes] | None:
        with self._lock:
            if key in self._items:
                self._items.move_to_end(key)
            return self._items.get(key)

    def put(self, key: str, value: tuple[str, bytes]) -> None:
        with self._lock:
            if key in self._items:
                return
            self._items[key] = value
            self.size += len(value[1])
            while self.size > self.limit:
                _, (_, dropped) = self._items.popitem(last=False)
                self.size -= len(dropped)


shelf = Shelf(CACHE_BYTES)


def load(db: Session, picture_id: str) -> tuple[str, bytes] | None:
    kept = shelf.get(picture_id)
    if kept is not None:
        return kept
    picture = db.get(Picture, picture_id, options=[undefer(Picture.content)])
    if picture is None:
        return None
    value = picture.media_type, picture.content
    shelf.put(picture_id, value)
    return value


# ---------- Dọn ----------


def purge_unused(db: Session) -> int:
    """Xoá hình không còn câu hỏi nào dùng: tải lên rồi bỏ, hoặc câu đã bị xoá."""
    used: set[str] = set()
    for images in db.scalars(select(Question.images).where(cast(Question.images, Text) != "[]")):
        used.update(images or [])
    old = [
        picture_id
        for picture_id in db.scalars(select(Picture.id).where(Picture.created_at < now() - UNUSED_AFTER))
        if picture_id not in used
    ]
    if not old:
        return 0
    for questions in db.scalars(select(QuickTest.questions).execution_options(yield_per=50)):
        for question in questions or []:
            used.update(question.get("images") or [])
    old = [picture_id for picture_id in old if picture_id not in used]
    for start in range(0, len(old), 500):
        db.execute(delete(Picture).where(Picture.id.in_(old[start : start + 500])))
    db.commit()
    return len(old)
