"""Kho ôn tập: ai được ôn, ôn câu nào, và câu sắp thi không bao giờ lộ đáp án qua đường này."""

from concurrent.futures import ThreadPoolExecutor
from datetime import datetime, timedelta, timezone
from random import Random

import pytest
from sqlalchemy import select, update

from app.models import PracticeRecord, Question
from app.practice import choose
from tests.test_exam_flow import assign, iso, setup  # noqa: F401


def pool(client, s, **body):
    response = client.put(f"/api/courses/{s['course']['id']}/practice", json={"open": True, **body}, headers=s["teacher"])
    assert response.status_code == 200, response.text
    return response.json()


def draw(client, s, **params):
    response = client.get(f"/api/practice/{s['course']['id']}/questions", params=params, headers=s["student"])
    assert response.status_code == 200, response.text
    return response.json()["items"]


def reply(client, s, question, right: bool, headers=None):
    picked = [choice["id"] for choice in question["choices"] if choice["is_correct"] is right]
    if question["kind"] == "single":
        picked = picked[:1]
    body = {"question_id": question["id"], "choice_ids": picked}
    return client.post(f"/api/practice/{s['course']['id']}/answers", json=body, headers=headers or s["student"])


def test_teacher_opens_a_chapter_and_students_practise_it(client, setup):  # noqa: F811
    s = setup
    assert client.get("/api/practice", headers=s["student"]).json() == {"items": [], "total": 0}
    assert client.get(f"/api/practice/{s['course']['id']}", headers=s["student"]).status_code == 404

    opened = pool(client, s, chapter="Chương 2")
    # Câu tự luận ở Chương 4 không tự chấm được nên không nằm trong kho.
    assert [(c["chapter"], c["total"], c["open"]) for c in opened["chapters"]] == [("Chương 2", 1, 1), ("Chương 3", 1, 0)]
    course = client.get("/api/practice", headers=s["student"]).json()["items"][0]
    assert (course["name"], course["total"], course["done"], course["wrong"]) == ("Cơ sở dữ liệu", 1, 0, 0)

    paper = client.get(f"/api/practice/{s['course']['id']}/questions", headers=s["student"])
    assert [question["id"] for question in paper.json()["items"]] == [s["single"]["id"]]
    for leak in ("is_correct", "explanation", "Xác định duy nhất mỗi bộ."):
        assert leak not in paper.text

    verdict = reply(client, s, s["single"], right=False).json()
    assert verdict["right"] is False and verdict["explanation"] == "Xác định duy nhất mỗi bộ."
    assert verdict["correct_ids"] == [choice["id"] for choice in s["single"]["choices"] if choice["is_correct"]]
    course = client.get(f"/api/practice/{s['course']['id']}", headers=s["student"]).json()
    assert (course["done"], course["wrong"]) == (1, 1)
    assert len(draw(client, s, only_wrong=True)) == 1

    assert reply(client, s, s["single"], right=True).json()["right"] is True
    assert client.get(f"/api/practice/{s['course']['id']}", headers=s["student"]).json()["wrong"] == 0
    assert draw(client, s, only_wrong=True) == []
    figures = client.get(f"/api/courses/{s['course']['id']}/practice", headers=s["teacher"]).json()
    assert (figures["students"], figures["answers"]) == (1, 2)


def test_answers_are_checked_against_the_question(client, setup):  # noqa: F811
    s = setup
    pool(client, s)
    url = f"/api/practice/{s['course']['id']}/answers"
    single, multiple = s["single"], s["multiple"]

    def send(question, ids):
        return client.post(url, json={"question_id": question["id"], "choice_ids": ids}, headers=s["student"])

    assert send(single, [multiple["choices"][0]["id"]]).status_code == 422
    assert send(single, [choice["id"] for choice in single["choices"]]).status_code == 422
    assert send(single, []).status_code == 422
    correct = [choice["id"] for choice in multiple["choices"] if choice["is_correct"]]
    # Câu nhiều đáp án: chọn thiếu một ý cũng là sai, giống cách chấm bài thi.
    assert send(multiple, correct[:1]).json()["right"] is False
    assert send(multiple, correct).json()["right"] is True
    assert send(s["essay"], correct).status_code == 404


def test_question_in_an_unfinished_exam_is_hidden(client, setup):  # noqa: F811
    """Giảng viên quên đóng câu trong kho thì đáp án cũng không lộ trước hay trong lúc thi."""
    s = setup
    pool(client, s)
    assert len(draw(client, s)) == 2
    assignment = assign(client, s, opens_at=iso(60 * 24), closes_at=iso(60 * 25))
    assert draw(client, s) == []
    assert reply(client, s, s["single"], right=True).status_code == 404
    figures = client.get(f"/api/courses/{s['course']['id']}/practice", headers=s["teacher"]).json()
    assert [(c["open"], c["hidden"]) for c in figures["chapters"]] == [(1, 1), (1, 1)]

    change = {"opens_at": iso(-5), "closes_at": iso(60)}
    assert client.patch(f"/api/assignments/{assignment['id']}", json=change, headers=s["teacher"]).status_code == 200
    attempt = client.post(f"/api/assignments/{assignment['id']}/start", headers=s["student"]).json()
    client.post(f"/api/assignments/{assignment['id']}/close", json={"collect": False}, headers=s["teacher"])
    # Đã đóng nhưng còn người đang làm nốt: vẫn ẩn.
    assert draw(client, s) == []
    client.post(f"/api/attempts/{attempt['id']}/submit", headers=s["student"])
    assert len(draw(client, s)) == 2


def test_only_members_of_an_active_class_can_practise(client, setup, make_user):  # noqa: F811
    s = setup
    pool(client, s)
    outsider = make_user("la@example.com", name="Người Lạ")
    course = s["course"]["id"]
    assert client.get("/api/practice", headers=outsider).json()["total"] == 0
    assert client.get(f"/api/practice/{course}/questions", headers=outsider).status_code == 404
    assert reply(client, s, s["single"], True, headers=outsider).status_code == 404
    assert client.get("/api/practice", headers=s["teacher"]).status_code == 403

    archived = client.patch(f"/api/classes/{s['classroom']['id']}", json={"archived": True}, headers=s["teacher"])
    assert archived.status_code == 200, archived.text
    assert client.get("/api/practice", headers=s["student"]).json()["total"] == 0


def test_opening_a_question_is_not_an_edit(client, setup):  # noqa: F811
    s, before = setup, datetime(2026, 9, 1, 8, tzinfo=timezone.utc)
    ids = Question.id.in_([s["single"]["id"], s["multiple"]["id"]])
    with client.session_factory() as db:
        db.execute(update(Question).where(ids).values(updated_at=before))
        db.commit()
    assert client.put(f"/api/questions/{s['single']['id']}/practice", json={"open": True}, headers=s["teacher"]).json()["practice"] is True
    pool(client, s)
    with client.session_factory() as db:
        dates = db.scalars(select(Question.updated_at).where(ids)).all()
    assert [date if date.tzinfo else date.replace(tzinfo=timezone.utc) for date in dates] == [before, before]


def test_single_question_switch_and_essay_rule(client, setup):  # noqa: F811
    s = setup
    put = lambda question, value: client.put(f"/api/questions/{question['id']}/practice", json={"open": value}, headers=s["teacher"])  # noqa: E731
    assert put(s["single"], True).json()["practice"] is True
    assert put(s["essay"], True).status_code == 409
    url = f"/api/courses/{s['course']['id']}/questions"
    assert [q["id"] for q in client.get(url, params={"practice": True}, headers=s["teacher"]).json()["items"]] == [s["single"]["id"]]

    # Sửa câu mà không nhắc tới kho ôn tập thì trạng thái giữ nguyên.
    body = {key: s["single"][key] for key in ("kind", "chapter", "difficulty", "content", "explanation", "choices")}
    assert client.put(f"/api/questions/{s['single']['id']}", json=body, headers=s["teacher"]).json()["practice"] is True
    created = client.post(url, json={"kind": "essay", "content": "Trình bày chuẩn 2.", "practice": True}, headers=s["teacher"]).json()
    assert created["practice"] is False
    assert put(s["single"], False).json()["practice"] is False


def test_random_exam_skips_questions_students_already_know(client, setup):  # noqa: F811
    s = setup
    pool(client, s, chapter="Chương 2")
    url = f"/api/courses/{s['course']['id']}/exams/pick"
    rules = {"rules": [{"count": 3, "kind": "single"}]}
    assert client.post(url, json=rules, headers=s["teacher"]).json()["question_ids"] == []
    assert client.post(url, json=rules | {"with_practice": True}, headers=s["teacher"]).json()["question_ids"] == [s["single"]["id"]]


def test_most_missed_questions_need_enough_people(client, setup, make_user):  # noqa: F811
    s = setup
    pool(client, s)
    url = f"/api/courses/{s['course']['id']}/practice"
    for number in range(5):
        assert client.get(url, headers=s["teacher"]).json()["missed"] == []
        student = make_user(f"on{number}@example.com", name=f"Sinh Viên {number}")
        client.post("/api/classes/join", json={"code": s["classroom"]["code"]}, headers=student)
        assert reply(client, s, s["single"], right=number == 0, headers=student).status_code == 200
        # Lần sau làm đúng vì đã biết đáp án, không làm đổi tỉ lệ đúng ngay lần đầu.
        reply(client, s, s["single"], right=True, headers=student)
    missed = client.get(url, headers=s["teacher"]).json()["missed"]
    assert [(m["question_id"], m["students"], m["first_right"]) for m in missed] == [(s["single"]["id"], 5, 0.2)]


def test_choosing_questions_mixes_new_and_missed_ones():
    past = datetime(2026, 12, 1, tzinfo=timezone.utc)
    fresh = [(key, None, None) for key in range(20)]
    wrong = [(key, False, past) for key in range(100, 110)]
    known = [(key, True, past + timedelta(days=key)) for key in range(200, 205)]
    picked = choose(fresh + wrong + known, 9, Random(1))
    assert len(set(picked)) == 9
    assert sum(key >= 100 for key in picked) == 3 and not any(key >= 200 for key in picked)
    # Hết câu mới và câu sai thì ôn lại câu đã đúng, câu lâu chưa gặp trước.
    assert set(choose(wrong[:2] + known, 4, Random(1))) == {100, 101, 200, 201}
    assert len(choose(fresh + wrong + known, 50, Random(1))) == 35
    assert choose([], 10) == []


@pytest.mark.postgres
def test_two_first_answers_at_once_leave_one_record(client, setup):  # noqa: F811
    s = setup
    pool(client, s)
    with ThreadPoolExecutor(6) as workers:
        codes = list(workers.map(lambda _: reply(client, s, s["single"], right=True).status_code, range(6)))
    assert codes == [200] * 6
    with client.session_factory() as db:
        records = db.query(PracticeRecord).all()
        assert [(record.seen, record.right) for record in records] == [(6, 6)]
