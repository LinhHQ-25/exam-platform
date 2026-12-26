"""Thử tải: nhiều sinh viên cùng vào thi, lưu từng câu rồi cùng nộp. Chạy trên dữ liệu mẫu, không chạy trên dữ liệu thật.

    python scripts/thu_tai.py --sinh-vien 200 --nghi 3 --don 5 --pha 0

--nghi: số giây trung bình giữa hai lần lưu của một người (thi thật khoảng 30 giây, đặt nhỏ để dồn tải)
--don:  mọi người bắt đầu và nộp dồn trong bao nhiêu giây
--pha:  số kết nối gọi liên tục không nghỉ, giả làm kẻ phá

Máy chủ phải chạy với LIMIT_PER_IP và LIMIT_PER_SESSION thật lớn, vì ở đây mọi người dùng chung một địa chỉ IP.
Gặp 503 thì chờ theo Retry-After rồi gửi lại, giống hệt giao diện web. Cuối cùng đối chiếu với database xem có mất câu nào không.
"""

import argparse
import asyncio
import random
import statistics
import sys
import time
from collections import Counter, defaultdict
from datetime import timedelta
from pathlib import Path

import httpx
from sqlalchemy import delete, func, select

sys.path.insert(0, str(Path(__file__).resolve().parent.parent))

from app.database import SessionLocal  # noqa: E402
from app.models import Answer, Assignment, Attempt, ClassMember, Classroom, Exam, User  # noqa: E402
from app.security import open_session  # noqa: E402
from app.timeutil import now  # noqa: E402

times: dict[str, list[float]] = defaultdict(list)
retried: Counter = Counter()
failed: Counter = Counter()
noise: Counter = Counter()
saved: Counter = Counter()


def prepare(count: int) -> tuple[int, int, list[str]]:
    with SessionLocal() as db:
        exam = db.scalar(select(Exam).where(Exam.title.like("Kiểm tra giữa kỳ%")).limit(1))
        students = db.scalars(select(User).where(User.role == "student").order_by(User.id).limit(count)).all()
        if exam is None or len(students) < count:
            raise SystemExit(f"Cần dữ liệu mẫu có ít nhất {count} sinh viên. Chạy: python -m app.demo")
        code = f"T{random.randint(10000, 99999)}"
        room = Classroom(name=f"THU-TAI-{code}", code=code, teacher_id=exam.teacher_id, course_id=exam.course_id)
        db.add(room)
        db.flush()
        db.add_all(ClassMember(class_id=room.id, student_id=student.id) for student in students)
        work = Assignment(
            exam_id=exam.id, class_id=room.id, title="Thử tải", duration_minutes=90,
            opens_at=now() - timedelta(minutes=5), closes_at=now() + timedelta(hours=2),
        )  # fmt: skip
        db.add(work)
        tokens = [open_session(db, student) for student in students]
        db.commit()
        return room.id, work.id, tokens


async def call(client: httpx.AsyncClient, what: str, method: str, path: str, token: str, **body):
    begin = time.perf_counter()
    for _ in range(12):
        try:
            response = await client.request(method, path, headers={"Authorization": f"Bearer {token}"}, **body)
        except httpx.TransportError as error:
            retried[what, type(error).__name__] += 1
            await asyncio.sleep(random.uniform(1, 3))
            continue
        if response.status_code in (429, 503):
            retried[what, response.status_code] += 1
            await asyncio.sleep(float(response.headers.get("retry-after", 2)) * random.uniform(0.8, 1.4))
            continue
        if response.is_success:
            times[what].append((time.perf_counter() - begin) * 1000)
            return response.json()
        failed[what, response.status_code] += 1
        return None
    failed[what, "bỏ cuộc"] += 1
    return None


async def student(client: httpx.AsyncClient, work: int, token: str, think: float, ramp: float) -> None:
    await asyncio.sleep(random.uniform(0, ramp))
    await call(client, "mở trang", "GET", f"/assignments/{work}", token)
    attempt = await call(client, "bắt đầu", "POST", f"/assignments/{work}/start", token)
    if attempt is None:
        return
    for question in attempt["questions"]:
        await asyncio.sleep(random.uniform(0.5, 1.5) * think)
        body = {"choice_ids": [question["choices"][0]["id"]]} if question["choices"] else {"text": "Bài làm thử tải"}
        if await call(client, "lưu câu", "PUT", f"/attempts/{attempt['id']}/answers/{question['id']}", token, json=body):
            saved[attempt["id"]] += 1
    await asyncio.sleep(random.uniform(0, ramp))
    await call(client, "nộp bài", "POST", f"/attempts/{attempt['id']}/submit", token)


async def vandal(client: httpx.AsyncClient, stop: asyncio.Event) -> None:
    while not stop.is_set():
        try:
            noise[(await client.get("/samples")).status_code] += 1
        except httpx.TransportError as error:
            noise[type(error).__name__] += 1
            await asyncio.sleep(0.2)


async def run(options, work: int, tokens: list[str]) -> float:
    stop, limits = asyncio.Event(), httpx.Limits(max_connections=None, max_keepalive_connections=None)
    base = options.dia_chi.rstrip("/") + "/api"
    async with httpx.AsyncClient(base_url=base, timeout=60, limits=limits) as client:
        async with httpx.AsyncClient(base_url=base, timeout=60, limits=limits) as other:
            attack = [asyncio.create_task(vandal(other, stop)) for _ in range(options.pha)]
            begin = time.time()
            await asyncio.gather(*(student(client, work, token, options.nghi, options.don) for token in tokens))
            took = time.time() - begin
            stop.set()
            await asyncio.gather(*attack)
    return took


def main() -> None:
    parser = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    parser.add_argument("--sinh-vien", type=int, default=200)
    parser.add_argument("--nghi", type=float, default=3)
    parser.add_argument("--don", type=float, default=5)
    parser.add_argument("--pha", type=int, default=0)
    parser.add_argument("--dia-chi", default="http://127.0.0.1:8000")
    options = parser.parse_args()
    room, work, tokens = prepare(options.sinh_vien)
    try:
        took = asyncio.run(run(options, work, tokens))
        total = sum(len(values) for values in times.values())
        print(f"{len(tokens)} sinh viên, {total} yêu cầu trong {took:.0f} giây, {total / took:.0f} yêu cầu mỗi giây")
        for what, values in times.items():
            values.sort()
            print(
                f"  {what:<9} trung vị {statistics.median(values):6.0f} ms, 95% dưới {values[int(len(values) * 0.95)]:6.0f} ms, "
                f"chậm nhất {values[-1]:6.0f} ms"
            )
        print(f"  lỗi: {dict(failed) or 'không có'}; phải gửi lại: {dict(retried) or 'không có'}")
        if options.pha:
            print(f"  kẻ phá nhận về: {dict(noise)}")
        with SessionLocal() as db:
            kept = dict(
                db.execute(
                    select(Answer.attempt_id, func.count()).join(Attempt).where(Attempt.assignment_id == work).group_by(Answer.attempt_id)
                ).all()
            )
            done = db.scalar(
                select(func.count()).select_from(Attempt).where(Attempt.assignment_id == work, Attempt.submitted_at.is_not(None))
            )
        lost = sum(kept.get(attempt, 0) < number for attempt, number in saved.items())
        print(f"  trong database: {done}/{len(tokens)} bài đã nộp, {lost} bài bị mất câu")
    finally:
        with SessionLocal() as db:  # trả database về như cũ
            db.execute(delete(Answer).where(Answer.attempt_id.in_(select(Attempt.id).where(Attempt.assignment_id == work))))
            db.execute(delete(Attempt).where(Attempt.assignment_id == work))
            db.execute(delete(Assignment).where(Assignment.id == work))
            db.execute(delete(ClassMember).where(ClassMember.class_id == room))
            db.execute(delete(Classroom).where(Classroom.id == room))
            db.commit()


if __name__ == "__main__":
    main()
