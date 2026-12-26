"""Kiểm tra nhanh, phía người tổ chức: soạn đề, mở phòng, theo dõi và lấy điểm."""

import logging
import secrets
from datetime import timedelta
from io import BytesIO
from pathlib import Path

from fastapi import APIRouter, Depends, File, HTTPException, Response, UploadFile, status
from openpyxl import Workbook
from openpyxl.styles import Font
from sqlalchemy import func, select
from sqlalchemy.orm import Session

from app import audit, pictures, quick, ratelimit, wordfile
from app.access import not_found, owned_exam
from app.api import FieldError, Id, InvalidInput, Page, Paging, paginate, whole
from app.database import get_db
from app.models import QuickEntry, QuickTest, User
from app.routers.assignments import disarm_formulas, local, style_header
from app.routers.classes import CODE_ALPHABET, CODE_LENGTH
from app.routers.join import result_of
from app.schemas import (
    QuickEntryRow,
    QuickExtend,
    QuickKeyIn,
    QuickQuestion,
    QuickQuestionIn,
    QuickQuestionStat,
    QuickResult,
    QuickStats,
    QuickTestIn,
    QuickTestOut,
    QuickTestSummary,
    ReadFileOut,
)
from app.security import require_role
from app.timeutil import aware, now
from app.uploads import read_limited

log = logging.getLogger("exam.word")
router = APIRouter(prefix="/quick-tests", tags=["Kiểm tra nhanh"])
host_only = require_role("teacher", "tutor")
LETTERS = "ABCDEFGH"
LONGEST = timedelta(days=60)


def owned(test_id: int, user: User, db: Session) -> QuickTest:
    test = db.get(QuickTest, test_id)
    if test is None or test.owner_id != user.id:
        raise not_found("Không tìm thấy bài kiểm tra")
    if quick.settle(db, test):
        db.refresh(test)
    return test


def locked(test_id: int, user: User, db: Session) -> QuickTest:
    owned(test_id, user, db)
    return quick.lock(db, test_id)


def owned_entry(test: QuickTest, entry_id: int, db: Session) -> QuickEntry:
    entry = db.get(QuickEntry, entry_id)
    if entry is None or entry.test_id != test.id:
        raise not_found("Không tìm thấy học sinh này")
    return entry


def conflict(message: str) -> HTTPException:
    return HTTPException(status.HTTP_409_CONFLICT, message)


def new_code(db: Session) -> str:
    while True:
        code = "".join(secrets.choice(CODE_ALPHABET) for _ in range(CODE_LENGTH))
        if db.scalar(select(QuickTest.id).where(QuickTest.code == code)) is None:
            return code


# ---------- Dữ liệu trả về ----------


def figures(db: Session, ids: list[int]) -> dict[int, tuple]:
    rows = db.execute(
        select(QuickEntry.test_id, func.count(), func.count(QuickEntry.submitted_at), func.avg(QuickEntry.score))
        .where(QuickEntry.test_id.in_(ids))
        .group_by(QuickEntry.test_id)
    )
    return {row[0]: row[1:] for row in rows}


def summary(test: QuickTest, numbers: tuple) -> dict:
    joined, submitted, average = numbers
    return dict(
        id=test.id,
        code=test.code,
        title=test.title,
        mode=test.mode,
        state=test.state,
        duration_minutes=test.duration_minutes,
        question_count=len(test.questions),
        joined=joined,
        submitted=submitted,
        average=round(average, 2) if average is not None else None,
        created_at=test.created_at,
        started_at=test.started_at,
        ends_at=test.ends_at,
        ended_at=test.ended_at,
    )


def full(db: Session, test: QuickTest) -> QuickTestOut:
    return QuickTestOut(
        **summary(test, figures(db, [test.id]).get(test.id, (0, 0, None))),
        shuffle=test.shuffle,
        show_result=test.show_result,
        roster=test.roster,
        questions=[QuickQuestion(**question) for question in test.questions],
        server_time=now(),
    )


# ---------- Soạn đề ----------


def clean_question(number: int, data: QuickQuestionIn, images: list[str]) -> dict:
    filled = [(at, option.strip()) for at, option in enumerate(data.options, start=1) if option.strip()] if data.kind != "short" else []
    options = [option for _, option in filled]
    accepts = list(dict.fromkeys(text.strip() for text in data.accepts if text.strip())) if data.kind == "short" else []
    # Bỏ phương án trống thì số thứ tự của đáp án đúng phải dịch theo.
    answers = [new for new, (old, _) in enumerate(filled, start=1) if old in data.answers]
    return dict(
        id=number, kind=data.kind, text=data.text, images=images, options=options, answers=answers, accepts=accepts,
        explanation=data.explanation,
    )  # fmt: skip


def clean_roster(names: list[str]) -> list[str]:
    seen, roster = set(), []
    for name in names:
        name = " ".join(name.split())
        key = quick.name_key(name)
        if len(name) < 2:
            continue
        if key in seen:
            raise InvalidInput(
                f"Danh sách có hai bạn cùng tên {name}. Thêm chữ để phân biệt, ví dụ {name} A.",
                [FieldError(field="roster", message=f"Trùng tên {name}.")],
            )
        seen.add(key)
        roster.append(name)
    return roster


def apply(db: Session, user: User, test: QuickTest, data: QuickTestIn) -> None:
    already = [image for question in test.questions or [] for image in question["images"]]
    pictures.check(db, user, [image for question in data.questions for image in question.images], already)
    test.title = data.title
    test.mode = data.mode
    test.duration_minutes = data.duration_minutes
    test.shuffle = data.shuffle
    test.show_result = data.show_result
    test.ends_at = data.ends_at if data.mode == "anytime" else None
    test.roster = clean_roster(data.roster)
    test.questions = [
        clean_question(number, question, list(dict.fromkeys(question.images))) for number, question in enumerate(data.questions, start=1)
    ]
    test.updated_at = now()


def problem_of(question: dict) -> str | None:
    """Điều còn thiếu khiến câu này chưa dùng được; None nếu đã đủ."""
    if question["kind"] == "short":
        return None if question["accepts"] else "chưa có đáp án"
    if len(question["options"]) < 2:
        return "cần ít nhất hai phương án"
    if not question["answers"]:
        return "chưa chọn đáp án đúng"
    if question["kind"] == "single" and len(question["answers"]) > 1:
        return "chỉ được một đáp án đúng"
    return None


def check_ready(test: QuickTest) -> None:
    if not test.questions:
        raise InvalidInput("Đề chưa có câu hỏi nào.", [FieldError(field="questions", message="Thêm ít nhất một câu.")])
    errors = [
        FieldError(field=f"questions.{index}", message=f"Câu {index + 1} {problem}.")
        for index, question in enumerate(test.questions)
        if (problem := problem_of(question))
    ]
    if errors:
        raise InvalidInput(f"Còn {len(errors)} câu chưa xong. {errors[0].message}", errors)
    if test.mode == "anytime" and test.ends_at is not None and not now() < aware(test.ends_at) <= now() + LONGEST:
        raise InvalidInput(
            "Hạn chót phải sau lúc này và trong vòng 60 ngày.",
            [FieldError(field="ends_at", message="Chọn lại hạn chót.")],
        )


@router.get("", response_model=Page[QuickTestSummary])
def list_tests(paging: Paging = Depends(), user: User = Depends(host_only), db: Session = Depends(get_db)):
    query = select(QuickTest).where(QuickTest.owner_id == user.id).order_by(QuickTest.id.desc())
    tests, total = paginate(db, query, paging)
    for test in tests:
        if quick.settle(db, test):
            db.refresh(test)
    numbers = figures(db, [test.id for test in tests])
    return {"items": [summary(test, numbers.get(test.id, (0, 0, None))) for test in tests], "total": total}


def create(db: Session, user: User, **values) -> QuickTest:
    ratelimit.quick_created.check(db, str(user.id))
    ratelimit.quick_created.hit(db, str(user.id))
    return QuickTest(owner_id=user.id, code=new_code(db), created_at=now(), updated_at=now(), **values)


@router.post("", response_model=QuickTestOut, status_code=status.HTTP_201_CREATED)
def create_test(data: QuickTestIn, user: User = Depends(host_only), db: Session = Depends(get_db)):
    test = create(db, user)
    apply(db, user, test, data)
    db.add(test)
    db.commit()
    return full(db, test)


@router.post("/from-exam/{exam_id}", response_model=QuickTestOut, status_code=status.HTTP_201_CREATED)
def create_from_exam(exam_id: Id, user: User = Depends(require_role("teacher")), db: Session = Depends(get_db)):
    """Lấy các câu trắc nghiệm của một đề có sẵn. Câu tự luận bị bỏ qua vì kiểm tra nhanh chấm hoàn toàn tự động."""
    exam = owned_exam(exam_id, user, db)
    questions = [
        dict(
            id=number, kind=question.kind, text=question.content, images=question.images, options=[choice.content for choice in question.choices],
            answers=[at for at, choice in enumerate(question.choices, start=1) if choice.is_correct], accepts=[],
            explanation=question.explanation,
        )  # fmt: skip
        for number, question in enumerate((item.question for item in exam.items if item.question.kind != "essay"), start=1)
    ][:100]
    if not questions:
        raise conflict("Đề này chỉ có câu tự luận nên không dùng cho kiểm tra nhanh được.")
    test = create(
        db, user, title=exam.title, mode="together", duration_minutes=max(5, len(questions)), shuffle=True,
        show_result="score", roster=[], questions=questions, state="draft",
    )  # fmt: skip
    db.add(test)
    db.commit()
    return full(db, test)


@router.post("/read-file", response_model=ReadFileOut)
def read_file(file: UploadFile = File(...), user: User = Depends(host_only), db: Session = Depends(get_db)):
    """Lấy chữ, công thức và hình trong tệp Word, đánh dấu * trước phương án được gạch chân, tô đỏ hoặc tô nền."""
    ratelimit.files_read.check(db, str(user.id))
    ratelimit.files_read.hit(db, str(user.id))
    raw = read_limited(file, 10 * 1024 * 1024)
    if Path(file.filename or "").suffix.lower() != ".docx" or not raw.startswith(b"PK\x03\x04"):
        raise HTTPException(
            status.HTTP_422_UNPROCESSABLE_CONTENT, "Chỉ đọc được tệp Word .docx. Tệp .doc cũ thì mở bằng Word rồi lưu lại thành .docx."
        )

    def keep(picture: bytes) -> str | None:
        return pictures.store(db, user, picture).id if pictures.shape_of(picture) else None

    try:
        found = wordfile.read_exam(raw, keep)
    except InvalidInput:
        raise
    except Exception:
        log.exception("Không đọc được tệp Word")
        raise HTTPException(status.HTTP_422_UNPROCESSABLE_CONTENT, "Không đọc được tệp này.") from None
    if not found.text:
        raise HTTPException(status.HTTP_422_UNPROCESSABLE_CONTENT, "Tệp không có chữ nào.")
    db.commit()
    return ReadFileOut(text=found.text, pictures=found.pictures, formulas=found.formulas, unread=found.unread)


@router.get("/{test_id}", response_model=QuickTestOut)
def get_test(test_id: Id, user: User = Depends(host_only), db: Session = Depends(get_db)):
    return full(db, owned(test_id, user, db))


@router.put("/{test_id}", response_model=QuickTestOut)
def update_test(test_id: Id, data: QuickTestIn, user: User = Depends(host_only), db: Session = Depends(get_db)):
    test = locked(test_id, user, db)
    if test.state != "draft":
        raise conflict("Phòng đã mở nên không sửa đề được. Quay lại soạn đề trước, hoặc tạo bản sao.")
    apply(db, user, test, data)
    db.commit()
    return full(db, test)


@router.delete("/{test_id}", status_code=status.HTTP_204_NO_CONTENT)
def delete_test(test_id: Id, user: User = Depends(host_only), db: Session = Depends(get_db)):
    """Xoá cả tên và bài làm của học sinh."""
    test = locked(test_id, user, db)
    if test.state == "running":
        raise conflict("Bài đang diễn ra. Kết thúc trước rồi mới xoá được.")
    audit.record(db, user, "quick_deleted", "quick_test", test.id, title=test.title, entries=quick.head_count(db, test.id))
    db.delete(test)
    db.commit()


@router.post("/{test_id}/copy", response_model=QuickTestOut, status_code=status.HTTP_201_CREATED)
def copy_test(test_id: Id, user: User = Depends(host_only), db: Session = Depends(get_db)):
    source = owned(test_id, user, db)
    copied = create(
        db, user, title=source.title, mode=source.mode, duration_minutes=source.duration_minutes, shuffle=source.shuffle,
        show_result=source.show_result, roster=source.roster, questions=source.questions, state="draft",
    )  # fmt: skip
    db.add(copied)
    db.commit()
    return full(db, copied)


# ---------- Điều khiển phòng ----------


@router.post("/{test_id}/open", response_model=QuickTestOut)
def open_room(test_id: Id, user: User = Depends(host_only), db: Session = Depends(get_db)):
    """Làm cùng lúc: mở phòng chờ. Làm tự do: ai vào cũng làm được ngay."""
    test = locked(test_id, user, db)
    if test.state != "draft":
        raise conflict("Phòng đã mở rồi.")
    check_ready(test)
    test.state = "open"
    if test.mode == "anytime":
        test.state, test.started_at = "running", now()
    audit.record(db, user, "quick_opened", "quick_test", test.id, questions=len(test.questions))
    db.commit()
    return full(db, test)


@router.post("/{test_id}/back", response_model=QuickTestOut)
def back_to_draft(test_id: Id, user: User = Depends(host_only), db: Session = Depends(get_db)):
    test = locked(test_id, user, db)
    if test.state != "open":
        raise conflict("Chỉ sửa đề được khi bài chưa bắt đầu.")
    test.state = "draft"
    db.commit()
    quick.announce(test.id, "state")
    return full(db, test)


@router.post("/{test_id}/start", response_model=QuickTestOut)
def start(test_id: Id, user: User = Depends(host_only), db: Session = Depends(get_db)):
    test = locked(test_id, user, db)
    if test.state != "open":
        raise conflict("Bài đã bắt đầu rồi." if test.state == "running" else "Mở phòng trước rồi mới bắt đầu được.")
    test.state = "running"
    test.started_at = now() + quick.COUNTDOWN
    test.ends_at = test.started_at + timedelta(minutes=test.duration_minutes)
    db.commit()
    quick.announce(test.id, "state")
    return full(db, test)


@router.post("/{test_id}/extend", response_model=QuickTestOut)
def extend(test_id: Id, data: QuickExtend, user: User = Depends(host_only), db: Session = Depends(get_db)):
    """Thêm giờ cho tất cả những người chưa nộp."""
    test = locked(test_id, user, db)
    if test.state != "running":
        raise conflict("Bài không còn diễn ra.")
    more = timedelta(minutes=data.minutes)
    if test.mode == "together":
        test.ends_at = aware(test.ends_at) + more
    for entry in quick.open_entries(db, test):
        entry.deadline_at = aware(entry.deadline_at) + more
        if test.ends_at is not None:
            entry.deadline_at = min(entry.deadline_at, aware(test.ends_at))
    db.commit()
    quick.announce(test.id, "state")
    return full(db, test)


@router.post("/{test_id}/end", response_model=QuickTestOut)
def end(test_id: Id, user: User = Depends(host_only), db: Session = Depends(get_db)):
    test = locked(test_id, user, db)
    if test.state not in ("open", "running"):
        raise conflict("Bài đã kết thúc." if test.state == "ended" else "Phòng chưa mở.")
    quick.finish(db, test)
    db.commit()
    quick.announce(test.id, "state")
    return full(db, test)


@router.put("/{test_id}/key", response_model=QuickTestOut)
def fix_key(test_id: Id, data: QuickKeyIn, user: User = Depends(host_only), db: Session = Depends(get_db)):
    """Sửa đáp án đúng sau khi đã mở phòng, rồi chấm lại mọi bài đã nộp."""
    test = locked(test_id, user, db)
    questions = [dict(question) for question in test.questions]
    question = next((item for item in questions if item["id"] == data.question_id), None)
    if question is None:
        raise not_found("Đề không có câu này")
    before = {name: question[name] for name in ("answers", "accepts")}
    if question["kind"] == "short":
        question["accepts"] = list(dict.fromkeys(text.strip() for text in data.accepts if text.strip()))
    else:
        question["answers"] = sorted({at for at in data.answers if at <= len(question["options"])})
    problem = problem_of(question)
    if problem:
        raise InvalidInput(f"Câu này {problem}.", [FieldError(field="answers", message=f"Câu này {problem}.")])
    test.questions = questions
    regraded = db.scalars(
        select(QuickEntry).where(QuickEntry.test_id == test.id, QuickEntry.submitted_at.is_not(None)).with_for_update()
    ).all()
    for entry in regraded:
        quick.grade(test, entry)
    after = {name: question[name] for name in ("answers", "accepts")}
    audit.record(
        db, user, "quick_key_changed", "quick_test", test.id, question=question["id"], old=before, new=after, regraded=len(regraded)
    )
    db.commit()
    quick.announce(test.id, "entry")
    return full(db, test)


# ---------- Học sinh trong phòng ----------


def entry_row(entry: QuickEntry) -> QuickEntryRow:
    return QuickEntryRow(
        id=entry.id,
        name=entry.name,
        status="submitted" if entry.submitted_at else "working" if entry.started_at else "waiting",
        released=entry.token_hash is None,
        answered=sum(quick.answered(answer) for answer in entry.answers.values()),
        correct=entry.correct,
        score=entry.score,
        joined_at=entry.joined_at,
        started_at=entry.started_at,
        submitted_at=entry.submitted_at,
        auto_submitted=entry.auto_submitted,
        leaves=entry.leaves,
    )


def entries_of(db: Session, test: QuickTest) -> list[QuickEntry]:
    entries = db.scalars(select(QuickEntry).where(QuickEntry.test_id == test.id)).all()
    # Xếp theo tên rồi tới họ, như sổ điểm.
    return sorted(entries, key=lambda entry: (entry.name_key.split()[-1:], entry.name_key))


@router.get("/{test_id}/entries", response_model=Page[QuickEntryRow])
def list_entries(test_id: Id, user: User = Depends(host_only), db: Session = Depends(get_db)):
    return whole([entry_row(entry) for entry in entries_of(db, owned(test_id, user, db))])


@router.get("/{test_id}/entries/{entry_id}", response_model=QuickResult)
def get_entry(test_id: Id, entry_id: Id, user: User = Depends(host_only), db: Session = Depends(get_db)):
    test = owned(test_id, user, db)
    entry = owned_entry(test, entry_id, db)
    if entry.submitted_at is None:
        raise conflict("Học sinh này chưa nộp bài.")
    return result_of(test, entry, everything=True)


@router.post("/{test_id}/entries/{entry_id}/release", response_model=QuickEntryRow)
def release_entry(test_id: Id, entry_id: Id, user: User = Depends(host_only), db: Session = Depends(get_db)):
    """Cho học sinh vào lại từ máy khác bằng đúng tên cũ. Bài làm và đồng hồ giữ nguyên."""
    test = owned(test_id, user, db)
    entry = owned_entry(test, entry_id, db)
    entry.token_hash = None
    db.commit()
    quick.announce(test.id, "entry")
    return entry_row(entry)


@router.post("/{test_id}/entries/{entry_id}/reopen", response_model=QuickEntryRow)
def reopen_entry(test_id: Id, entry_id: Id, user: User = Depends(host_only), db: Session = Depends(get_db)):
    """Học sinh lỡ bấm nộp: mở lại bài với những câu đã làm, chừng nào phòng còn chạy."""
    test = locked(test_id, user, db)
    if test.state != "running":
        raise conflict("Bài đã kết thúc nên không mở lại được.")
    if test.show_result == "all":
        raise conflict("Học sinh đã xem được đáp án ngay khi nộp nên không mở lại được.")
    owned_entry(test, entry_id, db)
    entry = db.scalar(select(QuickEntry).where(QuickEntry.id == entry_id).with_for_update().execution_options(populate_existing=True))
    if entry.submitted_at is None:
        raise conflict("Học sinh này chưa nộp bài.")
    # Phòng làm cùng lúc thì theo giờ chung; làm tự do mà đã gần hết giờ thì cho ít nhất năm phút.
    if test.mode == "anytime":
        entry.deadline_at = max(aware(entry.deadline_at), now() + timedelta(minutes=5))
        if test.ends_at is not None:
            entry.deadline_at = min(entry.deadline_at, aware(test.ends_at))
    if aware(entry.deadline_at) <= now():
        raise conflict("Đã hết giờ làm bài. Bấm Thêm 5 phút trước rồi mở lại.")
    entry.submitted_at, entry.auto_submitted, entry.score, entry.correct = None, False, None, None
    audit.record(db, user, "quick_entry_reopened", "quick_test", test.id, name=entry.name)
    db.commit()
    quick.announce(test.id, "entry")
    return entry_row(entry)


@router.delete("/{test_id}/entries/{entry_id}", status_code=status.HTTP_204_NO_CONTENT)
def remove_entry(test_id: Id, entry_id: Id, user: User = Depends(host_only), db: Session = Depends(get_db)):
    test = owned(test_id, user, db)
    entry = owned_entry(test, entry_id, db)
    audit.record(db, user, "quick_entry_removed", "quick_test", test.id, name=entry.name, score=entry.score)
    db.delete(entry)
    db.commit()
    quick.announce(test.id, "entry")


# ---------- Kết quả ----------


def stats_of(test: QuickTest, entries: list[QuickEntry]) -> QuickStats:
    done = [entry for entry in entries if entry.submitted_at is not None and entry.score is not None]
    scores = [entry.score for entry in done]
    histogram = [0] * 10
    for score in scores:
        histogram[min(9, int(score))] += 1
    rows = []
    for question in test.questions:
        given = [entry.answers.get(str(question["id"])) for entry in done]
        blank = sum(not quick.answered(answer) for answer in given)
        right = sum(quick.is_right(question, answer) for answer in given)
        picks = [sum(at in (answer or {}).get("choice_ids", []) for answer in given) for at in range(1, len(question["options"]) + 1)]
        rows.append(QuickQuestionStat(id=question["id"], right=right, wrong=len(done) - blank - right, blank=blank, picks=picks))
    return QuickStats(
        submitted=len(done),
        average=round(sum(scores) / len(scores), 2) if scores else None,
        highest=max(scores, default=None),
        lowest=min(scores, default=None),
        histogram=histogram,
        questions=rows,
    )


@router.get("/{test_id}/stats", response_model=QuickStats)
def get_stats(test_id: Id, user: User = Depends(host_only), db: Session = Depends(get_db)):
    test = owned(test_id, user, db)
    return stats_of(test, entries_of(db, test))


def shown_answer(question: dict, answer: dict | None) -> str:
    if not quick.answered(answer):
        return ""
    if question["kind"] == "short":
        return answer["text"]
    return ", ".join(LETTERS[at - 1] for at in sorted(answer["choice_ids"]))


@router.get("/{test_id}/export")
def export(test_id: Id, user: User = Depends(host_only), db: Session = Depends(get_db)):
    test = owned(test_id, user, db)
    entries = entries_of(db, test)
    workbook = Workbook()
    sheet = workbook.active
    sheet.title = "Bảng điểm"
    sheet.append([test.title])
    sheet.append([f"{len(test.questions)} câu, {test.duration_minutes} phút, xuất lúc {local(now())}"])
    sheet.append([])
    sheet.append(["STT", "Họ và tên", "Điểm", "Số câu đúng", "Bắt đầu", "Nộp lúc", "Rời trang", "Ghi chú"])
    present = {entry.name_key for entry in entries}
    for number, entry in enumerate(entries, start=1):
        note = "Chưa làm" if entry.started_at is None else "Đang làm" if entry.submitted_at is None else "Hệ thống tự thu" if entry.auto_submitted else ""
        sheet.append([
            number, entry.name, float(entry.score) if entry.score is not None else None, entry.correct,
            local(entry.started_at), local(entry.submitted_at), entry.leaves or None, note,
        ])  # fmt: skip
    absent = [name for name in test.roster if quick.name_key(name) not in present]
    for number, name in enumerate(absent, start=len(entries) + 1):
        sheet.append([number, name, None, None, "", "", None, "Vắng"])
    sheet["A1"].font = Font(bold=True, size=14)
    style_header(sheet[4])
    for column, width in zip("ABCDEFGH", [6, 28, 9, 13, 17, 17, 11, 18]):
        sheet.column_dimensions[column].width = width
    sheet.freeze_panes = "A5"

    detail = workbook.create_sheet("Bài làm từng câu")
    detail.append(["Họ và tên", *[f"Câu {question['id']}" for question in test.questions]])
    detail.append(["Đáp án", *[" hoặc ".join(q["accepts"]) if q["kind"] == "short" else ", ".join(LETTERS[at - 1] for at in q["answers"]) for q in test.questions]])  # fmt: skip
    for entry in entries:
        if entry.submitted_at is not None:
            detail.append([entry.name, *[shown_answer(q, entry.answers.get(str(q["id"]))) for q in test.questions]])
    style_header(detail[1])
    detail.column_dimensions["A"].width = 28
    detail.freeze_panes = "B3"

    disarm_formulas(workbook)
    audit.record(db, user, "scores_exported", "quick_test", test.id, rows=len(entries))
    db.commit()
    buffer = BytesIO()
    workbook.save(buffer)
    return Response(
        buffer.getvalue(),
        media_type="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
        headers={"Content-Disposition": f'attachment; filename="bang-diem-{test.code}.xlsx"'},
    )
