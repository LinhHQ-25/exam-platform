"""Phần công khai: số liệu giới thiệu và đề mẫu, lấy từ database như mọi trang khác."""

import os
import threading
import time
from decimal import Decimal

from fastapi import APIRouter, Depends, status
from sqlalchemy import case, func, select
from sqlalchemy.orm import Session

from app import mailer, ratelimit
from app.access import not_found
from app.api import FieldError, InvalidInput, Page, whole
from app.context import client_ip
from app.database import get_db
from app.grading import score10
from app.models import Attempt, Classroom, QuickEntry, SampleResult, SampleSet, User
from app.schemas import SampleDetail, SampleResultIn, SampleResultOut, SampleSummary, SiteInfo
from app.timeutil import now

router = APIRouter(tags=["Trang công khai"])
KEEP_SECONDS = 60
SPREAD = (4, 6, 8, 10)  # ranh giới các khoảng 0–3, 4–5, 6–7, 8–9, 10
_cache: dict[str, tuple[float, SiteInfo]] = {}
_lock = threading.Lock()


def count(db: Session, model, *conditions) -> int:
    return db.scalar(select(func.count()).select_from(model).where(*conditions)) or 0


@router.get("/site", response_model=SiteInfo)
def site_info(db: Session = Depends(get_db)):
    """Trang chủ được mở nhiều nhất nên số liệu đếm lại mỗi phút một lần, không đếm theo từng lượt xem."""
    key = str(db.get_bind().url)
    with _lock:
        kept = _cache.get(key)
    if kept and kept[0] > time.monotonic():
        return kept[1]
    info = SiteInfo(
        teachers=count(db, User, User.role == "teacher"),
        students=count(db, User, User.role == "student"),
        classes=count(db, Classroom),
        submissions=count(db, Attempt, Attempt.submitted_at.is_not(None)) + count(db, QuickEntry, QuickEntry.submitted_at.is_not(None)),
        mail=mailer.enabled(),
        contact=os.environ.get("CONTACT_EMAIL", "").strip(),
        address=mailer.public_url() if mailer.has_public_url() else "",
    )
    with _lock:
        _cache[key] = (time.monotonic() + KEEP_SECONDS, info)
    return info


def summary(sample: SampleSet) -> dict:
    return dict(
        slug=sample.slug,
        title=sample.title,
        course=sample.course,
        symbol=sample.symbol,
        description=sample.description,
        minutes=sample.minutes,
        question_count=len(sample.questions),
        has_multiple=any(len(question["answers"]) > 1 for question in sample.questions),
    )


def find(db: Session, slug: str) -> SampleSet:
    sample = db.scalar(select(SampleSet).where(SampleSet.slug == slug))
    if sample is None:
        raise not_found("Không tìm thấy đề mẫu")
    return sample


@router.get("/samples", response_model=Page[SampleSummary])
def list_samples(db: Session = Depends(get_db)):
    samples = db.scalars(select(SampleSet).order_by(SampleSet.position, SampleSet.id)).all()
    return whole([SampleSummary(**summary(sample)) for sample in samples])


@router.get("/samples/{slug}", response_model=SampleDetail)
def get_sample(slug: str, db: Session = Depends(get_db)):
    sample = find(db, slug)
    return SampleDetail(**summary(sample), questions=sample.questions)


def spread_of(db: Session, sample: SampleSet, quick: bool) -> list[int]:
    bucket = case(*((SampleResult.score < edge, index) for index, edge in enumerate(SPREAD)), else_=len(SPREAD))
    rows = db.execute(
        select(bucket, func.count()).where(SampleResult.set_id == sample.id, SampleResult.quick.is_(quick)).group_by(bucket)
    )
    counts = [0] * (len(SPREAD) + 1)
    for index, number in rows:
        counts[index] = number
    return counts


@router.post("/samples/{slug}/results", response_model=SampleResultOut, status_code=status.HTTP_201_CREATED)
def submit_sample(slug: str, data: SampleResultIn, db: Session = Depends(get_db)):
    """Máy chủ tự chấm rồi mới ghi, nên phổ điểm công khai không nhận điểm do trình duyệt tự khai."""
    ratelimit.sample_by_ip.check(db, client_ip.get())
    ratelimit.sample_by_ip.hit(db, client_ip.get())
    sample = find(db, slug)
    if any(position < 0 or position >= len(sample.questions) for position in data.picks):
        raise InvalidInput("Đề không có câu này.", [FieldError(field="picks", message="Vị trí câu không đúng.")])
    correct = sum(sorted(set(chosen)) == sorted(sample.questions[at]["answers"]) for at, chosen in data.picks.items())
    total = len(data.picks)
    points = score10(Decimal(correct), Decimal(total))
    db.add(SampleResult(set_id=sample.id, quick=data.quick, score=points, at=now()))
    db.commit()
    spread = spread_of(db, sample, data.quick)
    return SampleResultOut(correct=correct, total=total, score10=points, spread=spread, taken=sum(spread))
