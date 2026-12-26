"""Đóng bài sớm, cộng giờ, mở lại bài, hạn phúc khảo và các luật quanh thời gian."""

import re
from datetime import datetime, timedelta, timezone

import pytest

from app.grading import fixed_order
from app.models import Assignment, Attempt
from tests.test_exam_flow import assign, iso, setup  # noqa: F401


def start(client, s, assignment, who="student") -> dict:
    return client.post(f"/api/assignments/{assignment['id']}/start", headers=s[who]).json()


def at(value: str) -> datetime:
    return datetime.fromisoformat(value.replace("Z", "+00:00"))


@pytest.fixture
def two(client, setup, make_user):  # noqa: F811
    """Hai sinh viên trong một lớp."""
    setup["second"] = make_user("sv2@example.com", name="Lê Thị Hai")
    client.post("/api/classes/join", json={"code": setup["classroom"]["code"]}, headers=setup["second"])
    return setup


def test_answers_stay_hidden_while_someone_is_still_working(client, two):
    s = two
    assignment = assign(client, s, show_result="after_close", allow_review=True)
    first, second = start(client, s, assignment), start(client, s, assignment, "second")
    client.post(f"/api/attempts/{first['id']}/submit", headers=s["student"])
    closed = client.post(f"/api/assignments/{assignment['id']}/close", json={}, headers=s["teacher"]).json()
    assert closed["state"] == "closed"
    result = f"/api/attempts/{first['id']}/result"
    # Người thứ hai vẫn được làm nốt, nên người thứ nhất chưa được xem đáp án ở bất kỳ đâu.
    assert client.get(f"/api/attempts/{second['id']}/clock", headers=s["second"]).json()["deadline_at"] == second["deadline_at"]
    assert client.get(result, headers=s["student"]).json()["questions"] == []
    assert client.get("/api/review", headers=s["student"]).json()["items"] == []
    assert client.get("/api/assignments", headers=s["student"]).json()["items"][0]["my_score"] is None
    client.post(f"/api/attempts/{second['id']}/submit", headers=s["second"])
    assert len(client.get(result, headers=s["student"]).json()["questions"]) == 3
    assert len(client.get("/api/review", headers=s["student"]).json()["items"]) == 1


def test_teacher_can_collect_every_paper_at_once(client, two):
    s = two
    assignment = assign(client, s)
    attempt = start(client, s, assignment)
    save = f"/api/attempts/{attempt['id']}/answers/{s['single']['id']}"
    choice = s["single"]["choices"][0]["id"]
    client.put(save, json={"choice_ids": [choice]}, headers=s["student"])
    closed = client.post(f"/api/assignments/{assignment['id']}/close", json={"collect": True}, headers=s["teacher"]).json()
    assert closed["submitted_count"] == 1
    assert client.get(f"/api/attempts/{attempt['id']}/clock", headers=s["student"]).json()["submitted"] is True
    assert client.put(save, json={"choice_ids": []}, headers=s["student"]).status_code == 409
    row = client.get(f"/api/assignments/{assignment['id']}/attempts", headers=s["teacher"]).json()["items"]
    assert sorted(item["status"] for item in row) == ["not_started", "submitted"]
    assert client.post(f"/api/assignments/{assignment['id']}/close", json={}, headers=s["teacher"]).status_code == 409


def test_later_closing_and_longer_time_reach_people_already_working(client, two):
    s = two
    assignment = assign(client, s, closes_at=iso(10), duration_minutes=30)
    attempt = start(client, s, assignment)
    url, clock = f"/api/assignments/{assignment['id']}", f"/api/attempts/{attempt['id']}/clock"

    def left() -> float:
        now = client.get(clock, headers=s["student"]).json()
        return (at(now["deadline_at"]) - at(now["server_time"])).total_seconds() / 60

    assert 9 < left() < 10.1  # bắt đầu muộn nên chỉ tới giờ đóng
    client.patch(url, json={"closes_at": iso(120)}, headers=s["teacher"])
    assert 29 < left() < 30.1
    client.patch(url, json={"duration_minutes": 45}, headers=s["teacher"])
    assert 44 < left() < 45.1
    client.patch(url, json={"duration_minutes": 5}, headers=s["teacher"])
    assert left() > 44  # không rút ngắn của người đã bắt đầu
    assert client.patch(url, json={"opens_at": iso(30)}, headers=s["teacher"]).status_code == 409


def test_extra_minutes_for_one_student(client, two):
    s = two
    assignment = assign(client, s)
    attempt = start(client, s, assignment)
    url = f"/api/attempts/{attempt['id']}/extend"
    longer = client.post(url, json={"minutes": 10}, headers=s["teacher"]).json()
    assert at(longer["deadline_at"]) - at(attempt["deadline_at"]) == timedelta(minutes=10)
    assert client.post(url, json={"minutes": 120}, headers=s["teacher"]).status_code == 200
    assert client.post(url, json={"minutes": 120}, headers=s["teacher"]).status_code == 409  # quá 240 phút
    row = next(r for r in client.get(f"/api/assignments/{assignment['id']}/attempts", headers=s["teacher"]).json()["items"] if r["attempt_id"])
    assert row["extra_minutes"] == 130
    history = client.get(f"/api/attempts/{attempt['id']}/history", headers=s["teacher"]).json()["items"]
    assert [entry["detail"]["minutes"] for entry in history] == [120, 10]


def test_paper_submitted_by_mistake_can_be_reopened(client, two):
    s = two
    assignment = assign(client, s, show_result="after_close")
    attempt = start(client, s, assignment)
    essay = f"/api/attempts/{attempt['id']}/answers/{s['essay']['id']}"
    client.put(essay, json={"text": "Bài làm dở"}, headers=s["student"])
    url = f"/api/attempts/{attempt['id']}/reopen"
    body = {"minutes": 15, "reason": "Bấm nộp nhầm"}
    assert client.post(url, json=body, headers=s["teacher"]).status_code == 409  # chưa nộp
    client.post(f"/api/attempts/{attempt['id']}/submit", headers=s["student"])
    client.put(f"{essay}/grade", json={"points": 1}, headers=s["teacher"])
    assert client.post(url, json=body | {"reason": " "}, headers=s["teacher"]).status_code == 422
    assert client.post(url, json=body, headers=s["teacher"]).status_code == 200
    again = client.get(f"/api/attempts/{attempt['id']}", headers=s["student"]).json()
    kept = {answer["question_id"]: answer["text"] for answer in again["answers"]}
    assert again["submitted_at"] is None and kept[s["essay"]["id"]] == "Bài làm dở"
    assert client.get("/api/assignments", headers=s["student"]).json()["items"][0]["my_status"] == "in_progress"
    client.put(essay, json={"text": "Bài làm xong"}, headers=s["student"])
    client.post(f"/api/attempts/{attempt['id']}/submit", headers=s["student"])
    review = client.get(f"/api/attempts/{attempt['id']}/review", headers=s["teacher"]).json()
    essay_row = next(answer for answer in review["answers"] if answer["kind"] == "essay")
    assert essay_row["text"] == "Bài làm xong" and essay_row["grade_status"] == "needs_review" and essay_row["earned"] is None


def test_reopening_is_refused_once_answers_are_out(client, two):
    s = two
    assignment = assign(client, s, show_result="after_submit")
    attempt = start(client, s, assignment)
    client.post(f"/api/attempts/{attempt['id']}/submit", headers=s["student"])
    body = {"minutes": 15, "reason": "Bấm nộp nhầm"}
    assert client.post(f"/api/attempts/{attempt['id']}/reopen", json=body, headers=s["teacher"]).status_code == 409


def test_appeals_have_a_deadline(client, two):
    s = two
    body = {"question_id": s["single"]["id"], "reason": "Xin xem lại điểm câu này"}
    for days, late, expected in ((7, 6, 201), (7, 8, 409), (0, 0, 409)):
        assignment = assign(client, s, show_result="after_submit", appeal_days=days)
        attempt = start(client, s, assignment)
        client.post(f"/api/attempts/{attempt['id']}/submit", headers=s["student"])
        client.put(
            f"/api/attempts/{attempt['id']}/answers/{s['essay']['id']}/grade", json={"points": 0}, headers=s["teacher"]
        )
        with client.session_factory() as db:
            db.get(Attempt, attempt["id"]).scored_at = datetime.now(timezone.utc) - timedelta(days=late)
            db.commit()
        shown = client.get(f"/api/attempts/{attempt['id']}/result", headers=s["student"]).json()
        assert (shown["appeal_until"] is None) == (days == 0)
        assert client.post(f"/api/attempts/{attempt['id']}/appeals", json=body, headers=s["student"]).status_code == expected


def test_score_notice_appears_when_grading_ends_not_when_submitted(client, two):
    """Bài tự luận nộp từ lâu nhưng hôm nay mới chấm xong thì hôm nay sinh viên phải thấy thông báo."""
    s = two
    assignment = assign(client, s, show_result="after_submit")
    attempt = start(client, s, assignment)
    client.put(f"/api/attempts/{attempt['id']}/answers/{s['essay']['id']}", json={"text": "Bài làm"}, headers=s["student"])
    client.post(f"/api/attempts/{attempt['id']}/submit", headers=s["student"])
    with client.session_factory() as db:
        row = db.get(Attempt, attempt["id"])
        row.submitted_at = datetime.now(timezone.utc) - timedelta(days=45)
        assert row.scored_at is None
        db.commit()
    client.put(f"/api/attempts/{attempt['id']}/answers/{s['essay']['id']}/grade", json={"points": 2}, headers=s["teacher"])
    notices = client.get("/api/notices", headers=s["student"]).json()["items"]
    assert any(notice["kind"] == "score" and "Đã có điểm" in notice["title"] for notice in notices)


def test_options_that_mention_others_keep_their_order(client, two):
    s = two
    texts = ["Khoá chính", "Khoá ngoại", "Chỉ mục", "Cả A và B"]
    question = client.post(
        f"/api/courses/{s['course']['id']}/questions",
        json={"kind": "single", "content": "Câu?", "choices": [{"content": text, "is_correct": text == "Cả A và B"} for text in texts]},
        headers=s["teacher"],
    ).json()
    exam = client.post(
        f"/api/courses/{s['course']['id']}/exams", json={"title": "Đề xáo", "items": [{"question_id": question["id"], "points": 10}]}, headers=s["teacher"]
    ).json()
    for _ in range(6):
        assignment = assign(client, s, exam_id=exam["id"], shuffle_choices=True)
        shown = start(client, s, assignment)["questions"][0]["choices"]
        assert [choice["content"] for choice in shown] == texts
    assert fixed_order(["1", "2", "Tất cả đều đúng"]) and not fixed_order(["Vitamin A", "Vitamin D", "Cả nước"])


def test_blank_text_and_vague_times_are_refused(client, two):
    s = two
    course = f"/api/courses/{s['course']['id']}"
    assert client.patch(course, json={"name": "   "}, headers=s["teacher"]).status_code == 422
    assert client.patch(f"/api/classes/{s['classroom']['id']}", json={"name": " \n "}, headers=s["teacher"]).status_code == 422
    body = {"exam_id": s["exam"]["id"], "class_id": s["classroom"]["id"], "duration_minutes": 30}
    for opens, closes in (("2026-12-26T08:00:00", "2026-12-26T09:00:00"), ("0001-01-01T00:00:00Z", "9999-12-31T23:59:59Z")):
        refused = client.post("/api/assignments", json=body | {"opens_at": opens, "closes_at": closes}, headers=s["teacher"])
        assert refused.status_code == 422, refused.text
    assert "múi giờ" in client.post("/api/assignments", json=body | {"opens_at": "2026-12-26T08:00:00", "closes_at": iso(9)}, headers=s["teacher"]).text


def test_archived_class_is_read_only_but_not_lost(client, two, make_user):
    s = two
    assignment = assign(client, s)
    attempt = start(client, s, assignment)
    client.post(f"/api/attempts/{attempt['id']}/submit", headers=s["student"])
    url = f"/api/classes/{s['classroom']['id']}"
    assert client.patch(url, json={"archived": True}, headers=s["teacher"]).json()["archived"] is True
    assert client.get("/api/assignments", headers=s["student"]).json()["total"] == 0
    assert client.get(f"/api/assignments?class_id={s['classroom']['id']}", headers=s["student"]).json()["total"] == 1
    late = make_user("sv3@example.com", name="Phạm Đến Muộn")
    assert client.post("/api/classes/join", json={"code": s["classroom"]["code"]}, headers=late).status_code == 409
    body = {"exam_id": s["exam"]["id"], "class_id": s["classroom"]["id"], "opens_at": iso(1), "closes_at": iso(60), "duration_minutes": 30}
    assert client.post("/api/assignments", json=body, headers=s["teacher"]).status_code == 409
    # Có bài nộp thì phải gõ tên lớp mới xoá được.
    assert client.get(url, headers=s["teacher"]).json()["submission_count"] == 1
    assert client.delete(url, headers=s["teacher"]).status_code == 409
    assert client.delete(f"{url}?confirm=DHKHMT19A", headers=s["teacher"]).status_code == 204
    with client.session_factory() as db:
        assert db.query(Assignment).count() == 0


def test_students_see_the_instructions_written_in_the_exam(client, two):
    s = two
    exam = client.get(f"/api/exams/{s['exam']['id']}", headers=s["teacher"]).json()
    items = [{"question_id": item["question"]["id"], "points": item["points"]} for item in exam["items"]]
    client.put(f"/api/exams/{exam['id']}", json={"title": exam["title"], "description": "Được dùng tài liệu giấy.", "items": items}, headers=s["teacher"])
    assignment = assign(client, s)
    assert client.get(f"/api/assignments/{assignment['id']}", headers=s["student"]).json()["description"] == "Được dùng tài liệu giấy."


def test_score_on_ten_rounds_the_same_everywhere(client, two):
    """2 trên 32 điểm là 0,625: trang kết quả và bảng điểm phải cùng làm tròn lên 0,63."""
    s = two
    items = [{"question_id": s["single"]["id"], "points": 2}, {"question_id": s["multiple"]["id"], "points": 30}]
    exam = client.post(f"/api/courses/{s['course']['id']}/exams", json={"title": "Đề lẻ", "items": items}, headers=s["teacher"]).json()
    assignment = assign(client, s, exam_id=exam["id"], show_result="after_submit")
    attempt = start(client, s, assignment)
    right = next(choice["id"] for choice in s["single"]["choices"] if choice["is_correct"])
    client.put(f"/api/attempts/{attempt['id']}/answers/{s['single']['id']}", json={"choice_ids": [right]}, headers=s["student"])
    result = client.post(f"/api/attempts/{attempt['id']}/submit", headers=s["student"]).json()
    row = next(r for r in client.get(f"/api/assignments/{assignment['id']}/attempts", headers=s["teacher"]).json()["items"] if r["attempt_id"])
    assert result["score10"] == row["score10"] == "0.63"


def test_quick_entry_submitted_by_mistake(client, make_user):
    from fastapi.testclient import TestClient

    from app.main import app

    host = make_user("gs@example.com", "tutor")
    test = {"title": "Kiểm tra", "questions": [{"kind": "short", "text": "1 + 1 = ?", "accepts": ["2"]}]}
    room = client.post("/api/quick-tests", json=test, headers=host).json()
    url = f"/api/quick-tests/{room['id']}"
    client.post(f"{url}/open", headers=host)
    pupil = TestClient(app)
    pupil.post(f"/api/join/{room['code']}", json={"name": "Học Sinh"})
    client.post(f"{url}/start", headers=host)
    with client.session_factory() as db:
        from app.models import QuickTest

        db.get(QuickTest, room["id"]).started_at -= timedelta(seconds=10)
        db.commit()
    assert pupil.get(f"/api/join/{room['code']}/paper").status_code == 200
    pupil.post(f"/api/join/{room['code']}/submit")
    entry = client.get(f"{url}/entries", headers=host).json()["items"][0]
    assert client.post(f"{url}/entries/{entry['id']}/reopen", headers=host).json()["status"] == "working"
    assert pupil.put(f"/api/join/{room['code']}/answers/1", json={"text": "2"}).status_code == 200
    assert pupil.post(f"/api/join/{room['code']}/submit").json()["score"] == "10.00"
    client.post(f"{url}/end", headers=host)
    assert client.post(f"{url}/entries/{entry['id']}/reopen", headers=host).status_code == 409


def test_the_health_check_that_uses_the_database_waits_in_line():
    from app import middleware

    assert middleware.HEALTH == "/api/health"
    assert not re.match("/api/health/db", middleware.HEALTH)
