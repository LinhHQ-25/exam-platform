"""Phát hiện bài giống nhau: bắt được cặp chép, và hầu như không báo nhầm khi không ai chép."""

import random
from datetime import timedelta

from sqlalchemy import select

from app.demo.build import Builder
from app.integrity import ResponseModel, Sheet, similar_pairs, tail
from app.models import Assignment, Attempt, ProctorEvent, User
from app.timeutil import now

KEYS = {question: (0,) for question in range(20)}
OPTIONS = {question: 4 for question in KEYS}


def honest_room(rng: random.Random, people: int = 45) -> list[Sheet]:
    """Phòng thi không ai chép: năng lực khác nhau, mỗi câu có một phương án sai hấp dẫn hơn các phương án khác."""
    difficulty = {question: rng.gauss(0, 1) for question in KEYS}
    sheets = []
    for person in range(people):
        theta = rng.gauss(0.6, 1)
        answers = {}
        for question in KEYS:
            right = rng.random() < 1 / (1 + 2.718 ** (difficulty[question] - theta))
            answers[question] = (0,) if right else (rng.choices([1, 2, 3], [6, 2, 1])[0],)
        sheets.append(Sheet(person, answers))
    return sheets


def test_poisson_binomial_tail():
    assert tail([0.5, 0.5], 0) == 1
    assert abs(tail([0.5, 0.5], 1) - 0.75) < 1e-12
    assert abs(tail([0.1, 0.2, 0.3], 3) - 0.006) < 1e-12


def test_honest_rooms_are_almost_never_flagged():
    strong = watch = 0
    for seed in range(60):
        sheets = honest_room(random.Random(seed))
        for pair in similar_pairs(ResponseModel(sheets, KEYS, OPTIONS), sheets):
            strong += pair.level == "strong"
            watch += 1
    # Mức mạnh cho phép 1% số phòng bị báo nhầm, mức cần xem 10%.
    assert strong <= 2 and watch <= 9


def test_copied_sheet_is_found():
    found = 0
    for seed in range(30):
        rng = random.Random(1000 + seed)
        sheets = honest_room(rng)
        source = min(sheets, key=lambda sheet: abs(sum(a == (0,) for a in sheet.answers.values()) - 12))
        copier = next(sheet for sheet in sheets if sheet is not source)
        for question in KEYS:
            if rng.random() < 0.9:
                copier.answers[question] = source.answers[question]
        pairs = similar_pairs(ResponseModel(sheets, KEYS, OPTIONS), sheets)
        found += any({pair.first, pair.second} == {source.attempt_id, copier.attempt_id} for pair in pairs)
    assert found >= 24


def test_report_compare_and_review(client):
    with client.session_factory() as db:
        made = Builder(db, seed=3, password="matkhau-thu-123").run()
        copied = {row["attempt_id"] for row in made.behavior_labels if row["loai"] == "chep_bai"}
        owner = db.scalar(select(User).where(User.email == "minhhanh@gv.example.com"))
        rooms = db.scalars(select(Assignment).join(Assignment.classroom).where(Assignment.title == "Kiểm tra giữa kỳ")).all()
        rooms = [room for room in rooms if room.classroom.teacher_id == owner.id]
        ids = [room.id for room in rooms]
        # Một người rời trang bốn lần, mỗi lần 20 giây.
        quiet = db.scalars(select(Attempt).where(Attempt.assignment_id == ids[0], Attempt.id.not_in(copied))).first()
        for minute in range(4):
            moment = quiet.started_at + timedelta(minutes=2 + minute * 3)
            db.add(ProctorEvent(attempt_id=quiet.id, kind="tab_hidden", detail="Rời trang 20 giây", at=moment))
        db.commit()
        quiet_id = quiet.id
    client.post("/api/auth/login", data={"username": "minhhanh@gv.example.com", "password": "matkhau-thu-123"})

    reports = {room: client.get(f"/api/assignments/{room}/integrity").json() for room in ids}
    assert all(report["ready"] for report in reports.values())
    assert quiet_id in [row["person"]["attempt_id"] for row in reports[ids[0]]["leaves"]]
    room, pair = next((room, pair) for room, report in reports.items() for pair in report["pairs"])
    a, b = pair["first"]["attempt_id"], pair["second"]["attempt_id"]
    assert pair["same"] > pair["expected"] and pair["same_wrong"] >= 1 and pair["review"] is None

    compared = client.get(f"/api/assignments/{room}/compare", params={"first": b, "second": a}).json()
    assert compared["first"]["attempt_id"] == a  # luôn theo một thứ tự, gọi ngược vẫn ra cùng kết quả
    assert sum(row["same"] for row in compared["answers"]) == pair["same"]
    assert sum(row["same_wrong"] for row in compared["answers"]) == pair["same_wrong"]

    url = f"/api/assignments/{room}/integrity/review"
    before = client.get(f"/api/attempts/{a}/review").json()["score"]
    body = {"first_id": b, "second_id": a, "verdict": "confirmed", "note": "Đã gọi hai em lên trao đổi."}
    assert client.put(url, json=body).status_code == 204
    again = client.get(f"/api/assignments/{room}/integrity").json()
    saved = next(item for item in again["pairs"] if item["first"]["attempt_id"] == a and item["second"]["attempt_id"] == b)
    assert saved["review"]["verdict"] == "confirmed"
    assert client.get(f"/api/attempts/{a}/review").json()["score"] == before  # không tự trừ điểm
    assert client.put(url, json={**body, "verdict": None}).status_code == 204
    assert client.get(f"/api/assignments/{room}/compare", params={"first": a, "second": b}).json()["review"] is None

    other_room = next(value for value in ids if value != room)
    assert client.get(f"/api/assignments/{other_room}/compare", params={"first": a, "second": b}).status_code == 404
    client.cookies.clear()
    assert client.get(f"/api/assignments/{room}/integrity").status_code == 401


def test_small_class_is_not_analysed(client, make_user):
    teacher = make_user("gv@example.com", "teacher")
    course = client.post("/api/courses", json={"name": "Thử", "code": ""}, headers=teacher).json()
    choices = [{"content": "A", "is_correct": True}, {"content": "B", "is_correct": False}]
    question = client.post(
        f"/api/courses/{course['id']}/questions", json={"kind": "single", "content": "?", "choices": choices}, headers=teacher
    ).json()
    items = [{"question_id": question["id"], "points": 1}]
    exam = client.post(f"/api/courses/{course['id']}/exams", json={"title": "Đề nhỏ", "items": items}, headers=teacher).json()
    room = client.post(
        "/api/classes", json={"name": "Lớp", "term": 1, "school_year": "2026-2027"}, headers=teacher
    ).json()
    window = {"opens_at": now().isoformat(), "closes_at": (now() + timedelta(hours=1)).isoformat()}
    body = {"exam_id": exam["id"], "class_id": room["id"], "duration_minutes": 30, "open_book": True, **window}
    assignment = client.post("/api/assignments", json=body, headers=teacher).json()
    assert assignment["open_book"] is True
    report = client.get(f"/api/assignments/{assignment['id']}/integrity", headers=teacher).json()
    assert report["ready"] is False and report["pairs"] == [] and report["min_people"] == 10
