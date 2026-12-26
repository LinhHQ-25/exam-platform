"""Kiểm tra nhanh, phía học sinh: vào phòng bằng mã và tên, không cần tài khoản.

Mỗi người giữ một vé ngẫu nhiên trong cookie HttpOnly, chỉ gửi kèm khi gọi đúng phòng đó. Database chỉ lưu
mã băm của vé, giống phiên đăng nhập.
"""

import secrets

from fastapi import APIRouter, Depends, HTTPException, Request, Response, status
from sqlalchemy import select
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session

from app import quick, ratelimit
from app.access import not_found
from app.api import FieldError, Id, InvalidInput
from app.context import client_ip
from app.database import get_db
from app.grading import GRACE
from app.models import QuickEntry, QuickTest
from app.schemas import (
    AnswerIn,
    JoinIn,
    JoinInfo,
    JoinStatus,
    QuickPaper,
    QuickPaperOption,
    QuickPaperQuestion,
    QuickResult,
    QuickResultQuestion,
    RosterName,
    SavedAnswer,
)
from app.security import hash_token, is_https
from app.timeutil import aware, now

router = APIRouter(prefix="/join", tags=["Vào thi bằng mã"])
COOKIE = "exam_guest"
KEEP = 30 * 24 * 60 * 60


def find_test(code: str, db: Session = Depends(get_db)) -> QuickTest:
    code = code.strip().upper()
    test = db.scalar(select(QuickTest).where(QuickTest.code == code)) if len(code) == 6 else None
    if test is None or test.state == "draft":
        ip = client_ip.get()
        ratelimit.quick_code_failures.check(db, ip)
        ratelimit.quick_code_failures.hit(db, ip)
        raise not_found("Không có phòng nào dùng mã này. Kiểm tra lại mã, hoặc hỏi người dạy xem phòng đã mở chưa.")
    if quick.settle(db, test):
        db.refresh(test)
    return test


def find_entry(db: Session, test: QuickTest, request: Request, lock: bool = False) -> QuickEntry | None:
    token = request.cookies.get(COOKIE)
    if not token:
        return None
    query = select(QuickEntry).where(QuickEntry.token_hash == hash_token(token), QuickEntry.test_id == test.id)
    return db.scalar(query.with_for_update().execution_options(populate_existing=True) if lock else query)


def my_entry(db: Session, test: QuickTest, request: Request, lock: bool = False) -> QuickEntry:
    entry = find_entry(db, test, request, lock)
    if entry is None:
        raise not_found("Bạn chưa vào phòng này trên máy đang dùng.")
    return entry


def set_ticket(response: Response, request: Request, test: QuickTest, token: str) -> None:
    response.set_cookie(
        COOKIE, token, max_age=KEEP, httponly=True, secure=is_https(request), samesite="strict", path=f"/api/join/{test.code}"
    )


def status_of(db: Session, test: QuickTest, entry: QuickEntry) -> JoinStatus:
    working = test.state == "running" and entry.submitted_at is None
    return JoinStatus(
        name=entry.name,
        title=test.title,
        host=test.owner.full_name,
        mode=test.mode,
        state=test.state,
        status="submitted" if entry.submitted_at else "working" if working else "waiting",
        joined=quick.head_count(db, test.id),
        starts_at=test.started_at if test.mode == "together" else None,
        deadline_at=entry.deadline_at or (test.ends_at if test.mode == "together" else None),
        server_time=now(),
    )


@router.get("/{code}", response_model=JoinInfo)
def info(request: Request, test: QuickTest = Depends(find_test), db: Session = Depends(get_db)):
    taken = set()
    if test.roster:
        taken = set(
            db.scalars(select(QuickEntry.name_key).where(QuickEntry.test_id == test.id, QuickEntry.token_hash.is_not(None)))
        )
    entry = find_entry(db, test, request)
    return JoinInfo(
        code=test.code,
        title=test.title,
        host=test.owner.full_name,
        mode=test.mode,
        state=test.state,
        duration_minutes=test.duration_minutes,
        question_count=len(test.questions),
        roster=[RosterName(name=name, taken=quick.name_key(name) in taken) for name in test.roster],
        me=entry.name if entry else None,
    )


@router.post("/{code}", response_model=JoinStatus, status_code=status.HTTP_201_CREATED)
def enter(
    data: JoinIn, request: Request, response: Response, test: QuickTest = Depends(find_test), db: Session = Depends(get_db)
):
    ip = client_ip.get()
    ratelimit.quick_joined.check(db, ip)
    ratelimit.quick_joined.hit(db, ip)
    entry = find_entry(db, test, request)
    if entry is not None:
        return status_of(db, test, entry)
    if test.state == "ended":
        raise HTTPException(status.HTTP_409_CONFLICT, "Bài kiểm tra này đã kết thúc.")
    name = " ".join(data.name.split())
    key = quick.name_key(name)
    if len(name) < 2:
        raise InvalidInput("Nhập họ và tên của bạn.", [FieldError(field="name", message="Nhập họ và tên của bạn.")])
    if test.roster:
        listed = next((item for item in test.roster if quick.name_key(item) == key), None)
        if listed is None:
            message = "Tên này không có trong danh sách. Chọn đúng tên của bạn."
            raise InvalidInput(message, [FieldError(field="name", message=message)])
        name = listed

    token = secrets.token_urlsafe(32)
    entry = db.scalar(
        select(QuickEntry).where(QuickEntry.test_id == test.id, QuickEntry.name_key == key).with_for_update()
    )
    taken = HTTPException(
        status.HTTP_409_CONFLICT,
        f"{name} đã vào phòng ở một máy khác. Nếu đó là bạn, nhờ người dạy bấm Cho vào lại. Nếu trùng tên, thêm tên đệm hoặc chữ để phân biệt.",
    )
    if entry is not None:
        if entry.token_hash is not None:
            raise taken
        entry.token_hash = hash_token(token)
    else:
        if quick.head_count(db, test.id) >= quick.MAX_ENTRIES:
            raise HTTPException(status.HTTP_409_CONFLICT, f"Phòng đã đủ {quick.MAX_ENTRIES} người.")
        entry = QuickEntry(test_id=test.id, name=name, name_key=key, token_hash=hash_token(token), joined_at=now())
        db.add(entry)
    try:
        db.commit()
    except IntegrityError:
        db.rollback()  # hai máy bấm cùng một tên trong cùng một lúc
        raise taken from None
    set_ticket(response, request, test, token)
    quick.announce(test.id, "entry")
    return status_of(db, test, entry)


@router.get("/{code}/me", response_model=JoinStatus)
def me(request: Request, test: QuickTest = Depends(find_test), db: Session = Depends(get_db)):
    """Trang chờ hỏi vài giây một lần để biết lúc nào bắt đầu."""
    return status_of(db, test, my_entry(db, test, request))


@router.get("/{code}/paper", response_model=QuickPaper)
def paper(request: Request, test: QuickTest = Depends(find_test), db: Session = Depends(get_db)):
    if test.state == "open" or (test.state == "running" and now() < aware(test.started_at)):
        raise HTTPException(status.HTTP_409_CONFLICT, "Bài chưa bắt đầu.")
    entry = my_entry(db, test, request, lock=True)
    if entry.submitted_at is not None or test.state != "running":
        db.rollback()
        raise HTTPException(status.HTTP_409_CONFLICT, "Bài đã nộp hoặc đã kết thúc.")
    if entry.started_at is None:
        quick.begin(test, entry)
        db.commit()
        quick.announce(test.id, "entry")
    by_id = {question["id"]: question for question in test.questions}
    questions = []
    for question_id in entry.question_order:
        question = by_id[question_id]
        order = entry.choice_order.get(str(question_id)) or list(range(1, len(question["options"]) + 1))
        questions.append(
            QuickPaperQuestion(
                id=question_id,
                kind=question["kind"],
                text=question["text"],
                images=question["images"],
                options=[QuickPaperOption(id=at, text=question["options"][at - 1]) for at in order],
            )
        )
    return QuickPaper(
        name=entry.name,
        title=test.title,
        host=test.owner.full_name,
        deadline_at=entry.deadline_at,
        server_time=now(),
        questions=questions,
        answers=[
            SavedAnswer(question_id=int(key), choice_ids=answer.get("choice_ids", []), text=answer.get("text", ""))
            for key, answer in entry.answers.items()
        ],
    )


@router.put("/{code}/answers/{question_id}", response_model=SavedAnswer)
def save_answer(
    question_id: Id, data: AnswerIn, request: Request, test: QuickTest = Depends(find_test), db: Session = Depends(get_db)
):
    question = next((item for item in test.questions if item["id"] == question_id), None)
    entry = my_entry(db, test, request, lock=True)
    if entry.started_at is None:
        raise HTTPException(status.HTTP_409_CONFLICT, "Bài chưa bắt đầu.")
    if entry.submitted_at is not None or now() > aware(entry.deadline_at) + GRACE:
        raise HTTPException(status.HTTP_409_CONFLICT, "Bài đã nộp, không sửa được nữa.")
    if question is None:
        raise not_found("Đề không có câu này")
    choice_ids = sorted(set(data.choice_ids))
    if any(at > len(question["options"]) for at in choice_ids) or (question["kind"] == "single" and len(choice_ids) > 1):
        raise HTTPException(status.HTTP_422_UNPROCESSABLE_CONTENT, "Phương án đã chọn không hợp lệ")
    text = data.text.strip()[:500] if question["kind"] == "short" else ""
    entry.answers = {**entry.answers, str(question_id): {"choice_ids": choice_ids, "text": text}}
    db.commit()
    quick.announce(test.id, "entry")
    return SavedAnswer(question_id=question_id, choice_ids=choice_ids, text=text)


@router.post("/{code}/leaves", status_code=status.HTTP_204_NO_CONTENT)
def left_page(request: Request, test: QuickTest = Depends(find_test), db: Session = Depends(get_db)):
    """Học sinh chuyển sang ứng dụng khác trong lúc làm bài."""
    entry = my_entry(db, test, request, lock=True)
    if entry.started_at is not None and entry.submitted_at is None and entry.leaves < 999:
        entry.leaves += 1
        db.commit()
        quick.announce(test.id, "entry")
    else:
        db.rollback()


def result_of(test: QuickTest, entry: QuickEntry, everything: bool = False) -> QuickResult:
    ended = test.state == "ended"
    score_visible = everything or ended or test.show_result != "end"
    details = everything or ended or test.show_result == "all"
    by_id = {question["id"]: question for question in test.questions}
    questions = []
    for question_id in entry.question_order if details else []:
        question = by_id[question_id]
        answer = entry.answers.get(str(question_id)) or {}
        order = entry.choice_order.get(str(question_id)) or list(range(1, len(question["options"]) + 1))
        questions.append(
            QuickResultQuestion(
                id=question_id,
                kind=question["kind"],
                text=question["text"],
                images=question["images"],
                options=[QuickPaperOption(id=at, text=question["options"][at - 1]) for at in order],
                choice_ids=answer.get("choice_ids", []),
                given=answer.get("text", ""),
                right=quick.is_right(question, answer),
                answers=question["answers"],
                accepts=question["accepts"],
                explanation=question["explanation"],
            )
        )
    return QuickResult(
        name=entry.name,
        title=test.title,
        submitted_at=entry.submitted_at,
        auto_submitted=entry.auto_submitted,
        total=len(test.questions),
        correct=entry.correct if score_visible else None,
        score=entry.score if score_visible else None,
        details_visible=details,
        ended=ended,
        show_result=test.show_result,
        questions=questions,
    )


@router.post("/{code}/submit", response_model=QuickResult)
def submit(request: Request, test: QuickTest = Depends(find_test), db: Session = Depends(get_db)):
    entry = my_entry(db, test, request, lock=True)
    if entry.started_at is None:
        db.rollback()
        raise HTTPException(status.HTTP_409_CONFLICT, "Bạn chưa làm bài này.")
    if entry.submitted_at is None:
        quick.close(test, entry, automatic=now() > aware(entry.deadline_at))
        db.commit()
        quick.announce(test.id, "entry")
    return result_of(test, entry)


@router.get("/{code}/result", response_model=QuickResult)
def result(request: Request, test: QuickTest = Depends(find_test), db: Session = Depends(get_db)):
    entry = my_entry(db, test, request)
    if entry.submitted_at is None:
        raise HTTPException(status.HTTP_409_CONFLICT, "Bài chưa nộp.")
    return result_of(test, entry)
