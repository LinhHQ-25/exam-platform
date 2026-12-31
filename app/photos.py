"""Ảnh chụp bài viết tay của câu tự luận: nhận, đọc lại và đường dẫn riêng để chụp bằng điện thoại.

Ảnh bài làm là dữ liệu cá nhân, khác hình minh hoạ của câu hỏi: lần nào xem cũng phải kiểm tra người xem là chủ bài
hoặc giảng viên của lớp. Trình duyệt đã vẽ lại ảnh trước khi gửi nên vị trí chụp và tên máy không đi kèm.
"""

import base64
import hashlib
import hmac
from collections import defaultdict
from dataclasses import dataclass
from datetime import datetime, timedelta, timezone

from fastapi import HTTPException, Response, status
from sqlalchemy import func, select
from sqlalchemy.orm import Session, joinedload, object_session, undefer

from app import security
from app.access import not_found
from app.api import FieldError, InvalidInput
from app.models import Answer, AnswerPhoto, Attempt, ExamQuestion
from app.pictures import shape_of
from app.realtime import hub
from app.timeutil import now

MAX_BYTES = 4 * 1024 * 1024
MAX_PER_QUESTION = 6
LINK_LIFE = timedelta(minutes=15)


# ---------- Nhận và xoá ----------


def essay_item(db: Session, attempt: Attempt, question_id: int) -> ExamQuestion:
    item = db.get(ExamQuestion, (attempt.assignment.exam_id, question_id), options=[joinedload(ExamQuestion.question)])
    if item is None or item.question.kind != "essay":
        raise not_found("Không có câu tự luận này trong bài")
    return item


def add(db: Session, attempt: Attempt, question_id: int, photo_id: str, raw: bytes) -> AnswerPhoto:
    """Thêm một trang. Trình duyệt tự đặt mã ảnh, nên mất mạng giữa chừng rồi gửi lại cũng không bị thành hai ảnh.

    Bài làm phải được khoá trước khi gọi, để hai máy gửi cùng lúc không vượt quá số ảnh cho phép.
    """
    essay_item(db, attempt, question_id)
    if not attempt.assignment.allow_photos:
        raise HTTPException(status.HTTP_409_CONFLICT, "Bài này không nhận ảnh chụp bài viết tay.")
    known = db.get(AnswerPhoto, photo_id)
    if known is not None:
        if (known.attempt_id, known.question_id) != (attempt.id, question_id):
            raise HTTPException(status.HTTP_409_CONFLICT, "Mã ảnh này đã được dùng.")
        return known
    shape = shape_of(raw)
    if shape is None:
        raise InvalidInput(
            "Chỉ nhận ảnh JPG, PNG hoặc WebP, mỗi cạnh không quá 6000 điểm ảnh.",
            [FieldError(field="file", message="Tệp này không phải ảnh dùng được.")],
        )
    answer = db.get(Answer, (attempt.id, question_id))
    if answer is None:
        answer = Answer(attempt_id=attempt.id, question_id=question_id, choice_ids=[], text="", photo_count=0)
        db.add(answer)
    if answer.photo_count >= MAX_PER_QUESTION:
        raise HTTPException(status.HTTP_409_CONFLICT, f"Mỗi câu nộp nhiều nhất {MAX_PER_QUESTION} ảnh.")
    last = db.scalar(
        select(func.max(AnswerPhoto.position)).where(AnswerPhoto.attempt_id == attempt.id, AnswerPhoto.question_id == question_id)
    )
    photo = AnswerPhoto(
        id=photo_id,
        attempt_id=attempt.id,
        question_id=question_id,
        position=(last or 0) + 1,
        media_type=shape.media_type,
        width=shape.width,
        height=shape.height,
        size=len(raw),
        created_at=now(),
        content=raw,
    )
    db.add(photo)
    answer.photo_count += 1
    answer.saved_at = photo.created_at
    save(db, attempt)
    return photo


def remove(db: Session, attempt: Attempt, photo_id: str, question_id: int | None = None) -> None:
    """Xoá một ảnh; ảnh không còn thì coi như đã xoá, vì có thể người dùng bấm hai lần."""
    photo = db.get(AnswerPhoto, photo_id)
    if photo is None or photo.attempt_id != attempt.id or question_id not in (None, photo.question_id):
        return
    answer = db.get(Answer, (attempt.id, photo.question_id))
    db.delete(photo)
    if answer is not None:
        answer.photo_count = max(0, answer.photo_count - 1)
        answer.saved_at = now()
    save(db, attempt)


def save(db: Session, attempt: Attempt) -> None:
    assignment_id, student_id = attempt.assignment_id, attempt.student_id
    db.commit()
    hub.publish(assignment_id, {"type": "progress", "student_id": student_id})


# ---------- Đọc ----------


def listed(db: Session, attempt_id: int, question_id: int | None = None) -> list[AnswerPhoto]:
    query = select(AnswerPhoto).where(AnswerPhoto.attempt_id == attempt_id)
    if question_id is not None:
        query = query.where(AnswerPhoto.question_id == question_id)
    return list(db.scalars(query.order_by(AnswerPhoto.question_id, AnswerPhoto.position)))


def by_question(attempt: Attempt) -> dict[int, list[AnswerPhoto]]:
    """Ảnh của từng câu; bài không có ảnh nào thì không hỏi database."""
    found: dict[int, list[AnswerPhoto]] = defaultdict(list)
    if any(answer.photo_count for answer in attempt.answers):
        for photo in listed(object_session(attempt), attempt.id):
            found[photo.question_id].append(photo)
    return found


def contents(db: Session, attempt_id: int, question_id: int) -> list[tuple[str, bytes]]:
    query = (
        select(AnswerPhoto)
        .options(undefer(AnswerPhoto.content))
        .where(AnswerPhoto.attempt_id == attempt_id, AnswerPhoto.question_id == question_id)
        .order_by(AnswerPhoto.position)
    )
    return [(photo.media_type, photo.content) for photo in db.scalars(query)]


def show(db: Session, attempt_id: int, photo_id: str, question_id: int | None = None) -> Response:
    photo = db.get(AnswerPhoto, photo_id, options=[undefer(AnswerPhoto.content)])
    if photo is None or photo.attempt_id != attempt_id or question_id not in (None, photo.question_id):
        raise not_found("Không tìm thấy ảnh")
    # Không đặt Cache-Control: mặc định của /api là no-store, máy dùng chung không giữ lại bài làm của ai.
    return Response(photo.content, media_type=photo.media_type, headers={"Content-Security-Policy": "default-src 'none'; sandbox"})


# ---------- Đường dẫn cho điện thoại ----------


@dataclass
class Link:
    attempt_id: int
    question_id: int
    expires_at: datetime


def sign(text: str) -> str:
    digest = hmac.new(security.SECRET_KEY.encode(), f"chup-bai|{text}".encode(), hashlib.sha256).digest()
    return base64.urlsafe_b64encode(digest[:16]).rstrip(b"=").decode()


def make_link(attempt_id: int, question_id: int) -> tuple[str, datetime]:
    """Đường dẫn tự mang quyền và hạn dùng trong chữ ký, nên không cần đăng nhập trên điện thoại và không cần lưu lại.
    Bài nộp rồi thì đường dẫn cũng hết tác dụng, vì mọi thao tác ghi đều kiểm tra bài còn làm được không."""
    expires = int((now() + LINK_LIFE).timestamp())
    text = f"{attempt_id}-{question_id}-{expires}"
    return f"{text}-{sign(text)}", datetime.fromtimestamp(expires, timezone.utc)


def expired() -> HTTPException:
    return not_found("Đường dẫn chụp bài đã hết hạn. Mở mã QR mới trên máy đang làm bài")


def read_link(token: str) -> Link:
    parts = token.split("-", 3)  # phần cuối là chữ ký, có thể tự chứa dấu gạch ngang
    if len(parts) == 4 and all(part.isascii() and part.isdigit() and len(part) <= 12 for part in parts[:3]):
        if hmac.compare_digest(sign("-".join(parts[:3])).encode(), parts[3].encode()):
            attempt_id, question_id, expires = (int(part) for part in parts[:3])
            if expires > now().timestamp():
                return Link(attempt_id, question_id, datetime.fromtimestamp(expires, timezone.utc))
    raise expired()
