"""Các tình huống dễ làm sai điểm hoặc mất bài: sửa câu đã thi, bấm hai lần, chấm trùng lúc."""

import threading

import pytest
from sqlalchemy import select

from app import ai
from app.models import Answer, Attempt
from app.worker import run_once
from tests.test_exam_flow import assign, setup  # noqa: F401
from tests.test_stats_appeals import right, take, wrong


def body_of(question, **changes):
    keep = ("kind", "chapter", "difficulty", "content", "explanation", "rubric")
    return {**{key: question[key] for key in keep}, "choices": question["choices"], **changes}


def test_editing_question_keeps_student_choices(client, setup):  # noqa: F811
    s = setup
    assignment = assign(client, s, show_result="after_submit")
    attempt_id = take(client, s, assignment, s["student"], essay=5)
    question = s["single"]
    choices = [{**choice, "content": choice["content"] + " (đã sửa)"} for choice in question["choices"]]
    url = f"/api/questions/{question['id']}"
    edited = client.put(url, json=body_of(question, content="Khoá chính là gì?", choices=choices), headers=s["teacher"])
    assert edited.status_code == 200, edited.text
    assert [c["id"] for c in edited.json()["choices"]] == [c["id"] for c in question["choices"]]
    assert edited.json()["regraded"] == 0
    review = client.get(f"/api/attempts/{attempt_id}/review", headers=s["teacher"]).json()
    assert review["answers"][0]["choice_ids"] == right(question) and review["score"] == "10.00"

    removed = client.put(url, json=body_of(question, choices=question["choices"][:2]), headers=s["teacher"])
    assert removed.status_code == 409
    assert len(client.get(url, headers=s["teacher"]).json()["choices"]) == 3


def test_changing_answer_key_regrades_submitted_attempts(client, setup, make_user):  # noqa: F811
    s = setup
    other = make_user("sv2@example.com")
    client.post("/api/classes/join", json={"code": s["classroom"]["code"]}, headers=other)
    assignment = assign(client, s, show_result="after_submit")
    first = take(client, s, assignment, s["student"], essay=5)  # chọn đáp án cũ
    second = take(client, s, assignment, other, single=False, essay=5)  # chọn đúng phương án sẽ thành đáp án mới
    question = s["single"]
    new_key = wrong(question)[0]
    choices = [{**choice, "is_correct": choice["id"] == new_key} for choice in question["choices"]]
    url = f"/api/questions/{question['id']}"
    result = client.put(url, json=body_of(question, choices=choices), headers=s["teacher"]).json()
    assert result["regraded"] == 2
    scores = [
        client.get(f"/api/attempts/{attempt}/review", headers=s["teacher"]).json()["score"] for attempt in (first, second)
    ]
    assert scores == ["8.00", "10.00"]


def test_grade_history(client, setup):  # noqa: F811
    s = setup
    assignment = assign(client, s, show_result="after_submit")
    attempt_id = take(client, s, assignment, s["student"], essay=3)
    client.put(f"/api/attempts/{attempt_id}/answers/{s['essay']['id']}/grade", json={"points": 4}, headers=s["teacher"])
    history = client.get(f"/api/attempts/{attempt_id}/history", headers=s["teacher"]).json()["items"]
    assert [(row["detail"]["old"], row["detail"]["new"]) for row in history] == [("3.00", "4"), (None, "3")]
    assert history[0]["actor"] == "Nguyễn Minh Anh"
    assert client.get(f"/api/attempts/{attempt_id}/history", headers=s["student"]).status_code == 403


def test_teacher_grade_wins_over_slow_ai(client, setup, monkeypatch):  # noqa: F811
    s = setup
    for key, value in (("AI_PROVIDER", "openai"), ("AI_API_KEY", "khoa-thu"), ("AI_MODEL", "mo-hinh-thu")):
        monkeypatch.setenv(key, value)
    assignment = assign(client, s)
    attempt_id = take(client, s, assignment, s["student"])

    def slow(*args, **kwargs):
        # Giảng viên chấm tay đúng lúc AI còn đang trả lời.
        url = f"/api/attempts/{attempt_id}/answers/{s['essay']['id']}/grade"
        assert client.put(url, json={"points": 4.5}, headers=s["teacher"]).status_code == 200
        return {"points": 1, "feedback": "Muộn."}

    monkeypatch.setattr(ai, "complete_json", slow)
    run_once(client.session_factory)
    with client.session_factory() as db:
        answer = db.get(Answer, (attempt_id, s["essay"]["id"]))
        assert str(answer.points) == "4.50" and answer.grade_status == "reviewed" and answer.ai_points is None


def run_together(count, job):
    results, barrier = [None] * count, threading.Barrier(count)

    def work(index):
        barrier.wait()
        results[index] = job(index)

    threads = [threading.Thread(target=work, args=(index,)) for index in range(count)]
    for thread in threads:
        thread.start()
    for thread in threads:
        thread.join()
    return results


@pytest.mark.postgres
def test_simultaneous_start_save_and_submit(client, setup):  # noqa: F811
    s = setup
    assignment = assign(client, s)
    start = run_together(8, lambda _: client.post(f"/api/assignments/{assignment['id']}/start", headers=s["student"]))
    assert {response.status_code for response in start} == {200}
    assert len({response.json()["id"] for response in start}) == 1
    attempt_id = start[0].json()["id"]

    url = f"/api/attempts/{attempt_id}/answers/{s['single']['id']}"
    ids = [choice["id"] for choice in s["single"]["choices"]]
    saves = run_together(12, lambda i: client.put(url, json={"choice_ids": [ids[i % 3]]}, headers=s["student"]))
    assert {response.status_code for response in saves} == {200}

    submits = run_together(6, lambda _: client.post(f"/api/attempts/{attempt_id}/submit", headers=s["student"]))
    assert {response.status_code for response in submits} == {200}
    with client.session_factory() as db:
        assert len(db.scalars(select(Attempt)).all()) == 1
        assert len(db.scalars(select(Answer)).all()) == 3
