"""Luật của bài kiểm tra nhanh: chấm điểm, đồng hồ và trạng thái phòng thi."""

import re
import secrets
import unicodedata
from datetime import timedelta
from decimal import Decimal

from sqlalchemy import func, or_, select
from sqlalchemy.orm import Session

from app.grading import GRACE, fixed_order, score10
from app.models import QuickEntry, QuickTest
from app.realtime import hub
from app.timeutil import aware, now

# Bấm bắt đầu rồi vài giây sau đồng hồ mới chạy, để máy nào cũng kịp nhận lệnh và cùng đếm ngược.
COUNTDOWN = timedelta(seconds=5)
MAX_ENTRIES = 300


def room(test_id: int) -> str:
    return f"nhanh-{test_id}"


def announce(test_id: int, kind: str) -> None:
    hub.publish(room(test_id), {"type": kind})


def name_key(name: str) -> str:
    """Hai tên chỉ khác chữ hoa hay khoảng trắng là một người."""
    return " ".join(unicodedata.normalize("NFC", name).casefold().split())


# ---------- Chấm ----------


def as_numbers(value: str) -> set[Decimal]:
    """Các số mà một chuỗi có thể biểu diễn. Dấu phẩy là dấu thập phân; "1.234" có thể là 1234 hoặc 1,234."""
    text = value.replace(" ", "").replace("−", "-")
    forms = set()
    if re.fullmatch(r"[+-]?\d+([.,]\d+)?", text):
        forms.add(text.replace(",", "."))
    if re.fullmatch(r"[+-]?[1-9]\d{0,2}(\.\d{3})+(,\d+)?", text):
        forms.add(text.replace(".", "").replace(",", "."))
    return {Decimal(form) for form in forms}


def same_text(given: str, expected: str) -> bool:
    left, right = as_numbers(given), as_numbers(expected)
    if left and right:
        return bool(left & right)
    return name_key(given).rstrip(".") == name_key(expected).rstrip(".")


def answered(answer: dict | None) -> bool:
    return bool(answer and (answer.get("choice_ids") or (answer.get("text") or "").strip()))


def is_right(question: dict, answer: dict | None) -> bool:
    if not answered(answer):
        return False
    if question["kind"] == "short":
        return any(same_text(answer.get("text", ""), expected) for expected in question["accepts"])
    return sorted(answer.get("choice_ids", [])) == sorted(question["answers"])


def grade(test: QuickTest, entry: QuickEntry) -> None:
    entry.correct = sum(is_right(question, entry.answers.get(str(question["id"]))) for question in test.questions)
    entry.score = score10(Decimal(entry.correct), Decimal(len(test.questions)))


# ---------- Đồng hồ ----------


def shuffled(values: list[int]) -> list[int]:
    values = list(values)
    secrets.SystemRandom().shuffle(values)
    return values


def begin(test: QuickTest, entry: QuickEntry) -> None:
    """Phát đề cho một người: chốt thứ tự câu và hạn nộp."""
    ids = [question["id"] for question in test.questions]
    entry.question_order = shuffled(ids) if test.shuffle else ids
    entry.choice_order = {
        str(question["id"]): shuffled(range(1, len(question["options"]) + 1))
        for question in test.questions
        if test.shuffle and question["options"] and not fixed_order(question["options"])
    }
    if test.mode == "together":
        entry.started_at = max(aware(test.started_at), now())
        entry.deadline_at = test.ends_at
    else:
        entry.started_at = now()
        entry.deadline_at = entry.started_at + timedelta(minutes=test.duration_minutes)
        if test.ends_at is not None:
            entry.deadline_at = min(entry.deadline_at, aware(test.ends_at))


def close(test: QuickTest, entry: QuickEntry, automatic: bool) -> None:
    entry.submitted_at = min(now(), aware(entry.deadline_at)) if automatic else now()
    entry.auto_submitted = automatic
    grade(test, entry)


def open_entries(db: Session, test: QuickTest) -> list[QuickEntry]:
    return list(
        db.scalars(
            select(QuickEntry)
            .where(QuickEntry.test_id == test.id, QuickEntry.submitted_at.is_(None), QuickEntry.started_at.is_not(None))
            .with_for_update()
        )
    )


def finish(db: Session, test: QuickTest) -> None:
    """Kết thúc cả phòng: ai đang làm thì nộp những gì đã lưu."""
    for entry in open_entries(db, test):
        close(test, entry, automatic=True)
    test.state = "ended"
    test.ended_at = now()


def lock(db: Session, test_id: int) -> QuickTest | None:
    return db.scalar(
        select(QuickTest).where(QuickTest.id == test_id).with_for_update().execution_options(populate_existing=True)
    )


def settle(db: Session, test: QuickTest) -> bool:
    """Chốt những gì đã quá giờ của một phòng. Gọi trước khi đọc nên không phụ thuộc việc chạy nền."""
    if test.state != "running":
        return False
    late = now() - GRACE
    over = test.ends_at is not None and aware(test.ends_at) < late
    waiting = over or db.scalar(
        select(QuickEntry.id)
        .where(QuickEntry.test_id == test.id, QuickEntry.submitted_at.is_(None), QuickEntry.deadline_at < late)
        .limit(1)
    )
    if not waiting:
        return False
    fresh = lock(db, test.id)
    if fresh is None or fresh.state != "running":
        db.rollback()
        return False
    if over:
        finish(db, fresh)
    else:
        for entry in open_entries(db, fresh):
            if aware(entry.deadline_at) < late:
                close(fresh, entry, automatic=True)
    db.commit()
    announce(test.id, "entry")
    return True


def settle_overdue(db: Session) -> int:
    """Việc nền: chốt mọi phòng có người quá giờ."""
    late = now() - GRACE
    overdue = (
        select(QuickEntry.id)
        .where(QuickEntry.test_id == QuickTest.id, QuickEntry.submitted_at.is_(None), QuickEntry.deadline_at < late)
        .exists()
    )
    ids = db.scalars(
        select(QuickTest.id).where(QuickTest.state == "running", or_(QuickTest.ends_at < late, overdue)).limit(50)
    ).all()
    return sum(settle(db, db.get(QuickTest, test_id)) for test_id in ids)


def head_count(db: Session, test_id: int) -> int:
    return db.scalar(select(func.count()).select_from(QuickEntry).where(QuickEntry.test_id == test_id)) or 0
