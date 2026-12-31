"""Ảnh bài viết tay: ai được gửi, ai được xem, tính là đã làm bài, và AI đọc rồi chấm."""

import json
from datetime import timedelta
from decimal import Decimal

import pytest
from fastapi.testclient import TestClient

from app import ai, photos
from app.main import app
from app.middleware import MAX_PHOTO, Buffer, Overloaded
from app.models import Answer, AnswerPhoto
from app.timeutil import now
from app.worker import run_once
from tests.test_exam_flow import assign, setup  # noqa: F401
from tests.test_pictures import png

PNG = png(300, 400)


def name(number: int) -> str:
    return f"{number:032x}"


def start(client, s, **options):
    assignment = assign(client, s, **{"allow_photos": True, "show_result": "after_submit", **options})
    return assignment, client.post(f"/api/assignments/{assignment['id']}/start", headers=s["student"]).json()


def send(client, s, attempt, number=1, question="essay", raw=PNG, headers=None):
    url = f"/api/attempts/{attempt['id']}/answers/{s[question]['id']}/photos/{name(number)}"
    return client.put(url, files={"file": ("trang.png", raw)}, headers=headers or s["student"])


def submit(client, s, attempt):
    response = client.post(f"/api/attempts/{attempt['id']}/submit", headers=s["student"])
    assert response.status_code == 200, response.text
    return response.json()


def review(client, s, attempt) -> dict:
    answers = client.get(f"/api/attempts/{attempt['id']}/review", headers=s["teacher"]).json()["answers"]
    return next(answer for answer in answers if answer["kind"] == "essay")


def test_photos_are_kept_in_order_and_sending_twice_is_harmless(client, setup):  # noqa: F811
    s = setup
    _, attempt = start(client, s)
    assert attempt["photo_limit"] == photos.MAX_PER_QUESTION and attempt["photos"] == []
    for number in (1, 2, 2, 3):
        assert send(client, s, attempt, number).status_code == 200
    url = f"/api/attempts/{attempt['id']}/photos"
    assert [photo["id"] for photo in client.get(url, headers=s["student"]).json()["items"]] == [name(1), name(2), name(3)]

    shown = client.get(f"{url}/{name(2)}", headers=s["student"])
    assert shown.content == PNG and shown.headers["content-type"] == "image/png"
    assert shown.headers["cache-control"] == "no-store" and "sandbox" in shown.headers["content-security-policy"]

    for _ in range(2):
        assert client.delete(f"{url}/{name(2)}", headers=s["student"]).status_code == 204
    again = client.get(f"/api/attempts/{attempt['id']}", headers=s["student"]).json()
    assert [photo["id"] for photo in again["photos"]] == [name(1), name(3)]
    with client.session_factory() as db:
        assert db.get(Answer, (attempt["id"], s["essay"]["id"])).photo_count == 2


def test_only_pictures_for_essay_questions_within_the_limit(client, setup):  # noqa: F811
    s = setup
    _, attempt = start(client, s)
    assert send(client, s, attempt, raw=b"%PDF-1.7 " + b"0" * 100).status_code == 422
    assert send(client, s, attempt, raw=b"<svg onload=alert(1)>").status_code == 422
    assert send(client, s, attempt, question="single").status_code == 404
    for number in range(photos.MAX_PER_QUESTION):
        assert send(client, s, attempt, number).status_code == 200
    assert send(client, s, attempt, 99).status_code == 409
    submit(client, s, attempt)
    assert send(client, s, attempt, 100).status_code == 409
    assert client.delete(f"/api/attempts/{attempt['id']}/photos/{name(1)}", headers=s["student"]).status_code == 409

    _, closed = start(client, s, allow_photos=False, title="Không nhận ảnh")
    assert closed["photo_limit"] == 0
    assert send(client, s, closed, 200).status_code == 409
    # Mã ảnh đã thuộc về bài khác thì không chen vào được.
    _, other = start(client, s, title="Bài khác")
    assert send(client, s, other, 1).status_code == 409


def test_photo_counts_as_an_answer_and_waits_for_the_teacher(client, setup):  # noqa: F811
    s = setup
    assignment, attempt = start(client, s)
    send(client, s, attempt)
    row = client.get(f"/api/assignments/{assignment['id']}/attempts", headers=s["teacher"]).json()["items"][0]
    assert row["answered"] == 1
    result = submit(client, s, attempt)
    assert result["pending"] == 1
    essay = next(question for question in result["questions"] if question["kind"] == "essay")
    assert [photo["id"] for photo in essay["photos"]] == [name(1)] and essay["earned"] is None

    answer = review(client, s, attempt)
    assert answer["grade_status"] == "needs_review" and [photo["id"] for photo in answer["photos"]] == [name(1)]
    grade = f"/api/attempts/{attempt['id']}/answers/{s['essay']['id']}/grade"
    assert client.put(grade, json={"points": 4, "feedback": "Rõ ràng"}, headers=s["teacher"]).status_code == 200

    # Chụp rồi xoá hết ảnh thì vẫn là chưa làm.
    _, empty = start(client, s, title="Xoá hết ảnh")
    send(client, s, empty, 5)
    client.delete(f"/api/attempts/{empty['id']}/photos/{name(5)}", headers=s["student"])
    submit(client, s, empty)
    answer = review(client, s, empty)
    assert answer["grade_status"] == "reviewed" and answer["feedback"] == "Không có bài làm."


def test_only_the_student_and_the_class_teacher_see_a_photo(client, setup, make_user):  # noqa: F811
    s = setup
    _, attempt = start(client, s)
    send(client, s, attempt)
    url = f"/api/attempts/{attempt['id']}/photos/{name(1)}"
    assert client.get(url, headers=s["teacher"]).status_code == 200
    classmate = make_user("ban@example.com", name="Bạn Cùng Lớp")
    client.post("/api/classes/join", json={"code": s["classroom"]["code"]}, headers=classmate)
    for headers in (classmate, make_user("gv2@example.com", "teacher", "Giảng Viên Khác")):
        assert client.get(url, headers=headers).status_code == 404
    assert client.get(url).status_code == 401
    assert send(client, s, attempt, 2, headers=classmate).status_code == 404
    # Đúng người nhưng ghép mã ảnh với bài khác cũng không xem được.
    _, second = start(client, s, title="Bài thứ hai")
    assert client.get(f"/api/attempts/{second['id']}/photos/{name(1)}", headers=s["student"]).status_code == 404


def link(client, s, attempt) -> str:
    response = client.post(f"/api/attempts/{attempt['id']}/answers/{s['essay']['id']}/photo-link", headers=s["student"])
    assert response.status_code == 200, response.text
    return response.json()["token"]


def test_phone_link_reaches_one_question_only(client, setup):  # noqa: F811
    s = setup
    _, attempt = start(client, s, shuffle_questions=False)
    phone = TestClient(app)
    opened = phone.post("/api/photo-links", json={"token": link(client, s, attempt)})
    assert opened.status_code == 200
    assert (opened.json()["given_name"], opened.json()["number"], opened.json()["photos"]) == ("Linh", 3, [])
    # Ai cầm đường dẫn cũng mở được, nên trang không được lộ đề hay họ tên đầy đủ.
    assert s["essay"]["content"] not in opened.text and "Hồ Quang" not in opened.text
    ticket = opened.headers["set-cookie"]
    page = f"/api/photo-links/{attempt['id']}/{s['essay']['id']}"
    assert "HttpOnly" in ticket and "SameSite=strict" in ticket and f"Path={page};" in ticket

    assert phone.put(f"{page}/photos/{name(1)}", files={"file": ("a.png", PNG)}).status_code == 200
    assert phone.get(f"{page}/photos/{name(1)}").content == PNG
    assert client.get(f"/api/attempts/{attempt['id']}/photos", headers=s["student"]).json()["total"] == 1
    assert phone.delete(f"{page}/photos/{name(1)}").status_code == 204
    assert phone.get(page).json()["photos"] == []
    # Vé của câu này không mở được câu khác, kể cả khi tự tay gửi kèm.
    other = f"/api/photo-links/{attempt['id']}/{s['single']['id']}"
    stolen = {"Cookie": ticket.split(";")[0]}
    assert phone.get(other).status_code == 404 and TestClient(app).get(other, headers=stolen).status_code == 404
    # Dùng điện thoại chụp bài không bị coi là mở bài trên thiết bị khác.
    assert client.get(f"/api/attempts/{attempt['id']}/review", headers=s["teacher"]).json()["events"] == []

    submit(client, s, attempt)
    assert phone.get(page).status_code == 409
    assert phone.put(f"{page}/photos/{name(2)}", files={"file": ("a.png", PNG)}).status_code == 409


def test_phone_link_cannot_be_forged_or_reused_later(client, setup, monkeypatch):  # noqa: F811
    s = setup
    _, attempt = start(client, s)
    token = link(client, s, attempt)
    attempt_id, question_id, expires, signature = token.split("-", 3)
    phone = TestClient(app)
    for forged in (
        f"{int(attempt_id) + 1}-{question_id}-{expires}-{signature}",
        f"{attempt_id}-{question_id}-{int(expires) + 9999}-{signature}",
        f"{attempt_id}-{question_id}-{expires}-{'A' * 22}",
        f"{attempt_id}-{question_id}-{expires}",
        "x" * 40,
    ):
        assert phone.post("/api/photo-links", json={"token": forged}).status_code == 404, forged
    single = client.post(f"/api/attempts/{attempt['id']}/answers/{s['single']['id']}/photo-link", headers=s["student"])
    assert single.status_code == 404
    assert phone.post("/api/photo-links", json={"token": token}).status_code == 200
    page = f"/api/photo-links/{attempt_id}/{question_id}"
    assert phone.get(page).status_code == 200
    monkeypatch.setattr(photos, "now", lambda: now() + photos.LINK_LIFE + timedelta(seconds=5))
    assert phone.get(page).status_code == 404
    assert phone.post("/api/photo-links", json={"token": token}).status_code == 404


# ---------- AI ----------


@pytest.fixture
def with_ai(monkeypatch):
    for key, value in {"AI_PROVIDER": "openai", "AI_API_KEY": "khoa-gia", "AI_MODEL": "gia"}.items():
        monkeypatch.setenv(key, value)
    calls = []

    def complete(system, prompt, max_tokens=8000, images=()):
        calls.append((system, prompt, list(images)))
        reply = replies[min(len(calls), len(replies)) - 1]
        if isinstance(reply, Exception):
            raise reply
        return reply

    replies = []
    monkeypatch.setattr(ai, "complete", complete)
    monkeypatch.setattr("app.worker._ai_rests_until", 0.0)
    return calls, replies


SCORE = json.dumps({"criteria": [], "points": 3.5, "feedback": "Thiếu phụ thuộc bắc cầu."})


def test_ai_reads_the_photo_then_grades_what_it_read(client, setup, with_ai):  # noqa: F811
    calls, replies = with_ai
    replies += ["Dạng chuẩn 3 là dạng chuẩn 2 và …", SCORE]
    s = setup
    _, attempt = start(client, s)
    body = {"choice_ids": [], "text": "Phần gõ thêm."}
    client.put(f"/api/attempts/{attempt['id']}/answers/{s['essay']['id']}", json=body, headers=s["student"])
    send(client, s, attempt, 1)
    send(client, s, attempt, 2)
    submit(client, s, attempt)
    assert review(client, s, attempt)["grade_status"] == "waiting_ai"
    run_once(client.session_factory)

    (system, prompt, images), (_, grading, attached) = calls
    assert images == [("image/png", PNG)] * 2 and attached == []
    # Lúc chép chữ không cho AI biết câu hỏi hay barem, kẻo nó chép ra đáp án đúng thay cho sinh viên.
    assert s["essay"]["content"] not in system + prompt and "2NF" not in system + prompt
    assert "Phần gõ thêm." in grading and "Dạng chuẩn 3 là dạng chuẩn 2" in grading
    answer = review(client, s, attempt)
    assert Decimal(answer["ai_points"]) == Decimal("3.5") and answer["grade_status"] == "needs_review"
    assert answer["transcript"].startswith("Dạng chuẩn 3")


def test_busy_service_does_not_read_the_same_photo_twice(client, setup, with_ai, monkeypatch):  # noqa: F811
    calls, replies = with_ai
    replies += ["Chữ đã chép.", ai.AIBusy("Dịch vụ AI đang bận", 0), SCORE]
    s = setup
    _, attempt = start(client, s)
    send(client, s, attempt)
    submit(client, s, attempt)
    run_once(client.session_factory)
    assert review(client, s, attempt)["grade_status"] == "waiting_ai"
    monkeypatch.setattr("app.worker._ai_rests_until", 0.0)
    run_once(client.session_factory)
    assert [len(images) for _, _, images in calls] == [1, 0, 0]
    assert Decimal(review(client, s, attempt)["ai_points"]) == Decimal("3.5")


def test_unreadable_photo_goes_to_the_teacher_with_a_reason(client, setup, with_ai):  # noqa: F811
    _, replies = with_ai
    replies += [ai.UNREADABLE]
    s = setup
    _, attempt = start(client, s)
    send(client, s, attempt)
    submit(client, s, attempt)
    run_once(client.session_factory)
    answer = review(client, s, attempt)
    assert answer["grade_status"] == "needs_review" and answer["ai_points"] is None
    assert "không đọc được chữ" in answer["ai_error"]


def test_pictures_are_sent_the_way_each_service_expects():
    pages = [("image/jpeg", b"\xff\xd8\xff")]
    assert ai.message("openai", "Chép lại", []) == "Chép lại"
    first, text = ai.message("openai", "Chép lại", pages)
    assert first["image_url"]["url"] == "data:image/jpeg;base64,/9j/" and text == {"type": "text", "text": "Chép lại"}
    first, _ = ai.message("anthropic", "Chép lại", pages)
    assert first["source"] == {"type": "base64", "media_type": "image/jpeg", "data": "/9j/"}


# ---------- Quá tải ----------


def test_large_photos_are_refused_and_memory_is_bounded(client, setup):  # noqa: F811
    s = setup
    _, attempt = start(client, s)
    assert send(client, s, attempt, raw=PNG + b"0" * MAX_PHOTO).status_code == 413
    assert send(client, s, attempt, raw=PNG + b"0" * photos.MAX_BYTES).status_code == 413
    buffer = Buffer(10)
    with buffer.hold(6), pytest.raises(Overloaded):
        with buffer.hold(5):
            pass
    assert buffer.used == 0


def test_deleting_a_class_removes_its_photos(client, setup):  # noqa: F811
    s = setup
    _, attempt = start(client, s)
    send(client, s, attempt)
    assert client.delete(f"/api/classes/{s['classroom']['id']}", headers=s["teacher"]).status_code == 204
    with client.session_factory() as db:
        assert db.query(AnswerPhoto).count() == 0


def test_taking_a_photo_is_logged_but_is_not_a_warning(client, setup):  # noqa: F811
    s = setup
    assignment, attempt = start(client, s, proctoring=True)
    event = {"kind": "photo", "detail": "Mở phần chụp 40 giây"}
    assert client.post(f"/api/attempts/{attempt['id']}/events", json=event, headers=s["student"]).status_code == 204
    row = client.get(f"/api/assignments/{assignment['id']}/attempts", headers=s["teacher"]).json()["items"][0]
    assert (row["event_count"], row["last_event"]) == (0, None)
    log = client.get(f"/api/attempts/{attempt['id']}/review", headers=s["teacher"]).json()["events"]
    assert [entry["kind"] for entry in log] == ["photo"]
