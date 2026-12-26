"""Kiểm tra nhanh: người dạy mở phòng, học sinh vào bằng mã và tên, máy chủ tự chấm."""

from datetime import timedelta
from io import BytesIO

import pytest
from docx import Document
from docx.shared import RGBColor
from fastapi.testclient import TestClient
from openpyxl import load_workbook
from sqlalchemy import select

from app import quick, wordfile
from app.main import app
from app.models import QuickEntry, QuickTest
from app.timeutil import now

QUESTIONS = [
    {"kind": "single", "text": "2 + 2 = ?", "options": ["3", "4", "5", "22"], "answers": [2]},
    {"kind": "multiple", "text": "Số nào là số chẵn?", "options": ["1", "2", "3", "4"], "answers": [2, 4]},
    {"kind": "short", "text": "Một nửa của 5 là bao nhiêu?", "accepts": ["2,5"], "explanation": "5 : 2 = 2,5"},
]
BASE = {"title": "Ôn cuối tuần", "duration_minutes": 10, "shuffle": False, "questions": QUESTIONS}


@pytest.fixture
def host(make_user):
    return make_user("gia-su@example.com", "tutor", "Cô Lan")


@pytest.fixture
def phone(client):
    """Mỗi học sinh là một trình duyệt riêng, có cookie riêng."""
    return lambda: TestClient(app)


def make(client, host, **changes):
    answer = client.post("/api/quick-tests", json={**BASE, **changes}, headers=host)
    assert answer.status_code == 201, answer.text
    return answer.json()


def act(client, host, test, action, expect=200, **body):
    answer = client.post(f"/api/quick-tests/{test['id']}/{action}", headers=host, **({"json": body} if body else {}))
    assert answer.status_code == expect, answer.text
    return answer.json()


def skip_countdown(client, test):
    with client.session_factory() as db:
        row = db.get(QuickTest, test["id"])
        row.started_at -= quick.COUNTDOWN
        db.commit()


def enter(browser, test, name, expect=201):
    answer = browser.post(f"/api/join/{test['code']}", json={"name": name})
    assert answer.status_code == expect, answer.text
    return answer.json()


def reply(browser, test, answers):
    for number, value in answers.items():
        body = {"text": value} if isinstance(value, str) else {"choice_ids": value}
        assert browser.put(f"/api/join/{test['code']}/answers/{number}", json=body).status_code == 200


def test_whole_class_together(client, host, phone):
    test = make(client, host)
    an, binh = phone(), phone()
    assert an.get(f"/api/join/{test['code']}").status_code == 404  # chưa mở phòng
    act(client, host, test, "open")
    info = an.get(f"/api/join/{test['code'].lower()}").json()
    assert (info["title"], info["host"], info["question_count"], info["me"]) == ("Ôn cuối tuần", "Cô Lan", 3, None)
    assert enter(an, test, "  Nguyễn  An ")["status"] == "waiting"
    enter(binh, test, "Trần Bình")
    assert an.get(f"/api/join/{test['code']}/paper").status_code == 409  # chưa bắt đầu

    act(client, host, test, "start")
    assert an.get(f"/api/join/{test['code']}/paper").status_code == 409  # đang đếm ngược
    skip_countdown(client, test)
    paper = an.get(f"/api/join/{test['code']}/paper")
    assert paper.status_code == 200
    assert "answers\":[2]" not in paper.text and "accepts" not in paper.text and "2,5" not in paper.text  # không lộ đáp án
    binh.get(f"/api/join/{test['code']}/paper")

    reply(an, test, {1: [2], 2: [4, 2], 3: " 2.50 "})
    reply(binh, test, {1: [3], 2: [2]})
    done = an.post(f"/api/join/{test['code']}/submit").json()
    assert (done["score"], done["correct"], done["details_visible"], done["questions"]) == ("10.00", 3, False, [])
    assert an.put(f"/api/join/{test['code']}/answers/1", json={"choice_ids": [1]}).status_code == 409

    rows = {row["name"]: row for row in client.get(f"/api/quick-tests/{test['id']}/entries", headers=host).json()["items"]}
    assert rows["Nguyễn An"]["status"] == "submitted" and rows["Trần Bình"]["answered"] == 2

    act(client, host, test, "end")
    result = binh.get(f"/api/join/{test['code']}/result").json()
    assert (result["score"], result["auto_submitted"], result["details_visible"]) == ("0.00", True, True)
    assert result["questions"][2]["accepts"] == ["2,5"]
    stats = client.get(f"/api/quick-tests/{test['id']}/stats", headers=host).json()
    assert (stats["submitted"], stats["average"]) == (2, "5.00")
    assert stats["questions"][0] == {"id": 1, "right": 1, "wrong": 1, "blank": 0, "picks": [0, 1, 1, 0]}
    assert stats["questions"][2]["blank"] == 1


def test_anytime_has_own_clock_and_shows_answers(client, host, phone):
    test = make(client, host, mode="anytime", show_result="all")
    opened = act(client, host, test, "open")
    assert opened["state"] == "running"
    an = phone()
    enter(an, test, "An")
    paper = an.get(f"/api/join/{test['code']}/paper").json()
    assert an.get(f"/api/join/{test['code']}/paper").json()["deadline_at"] == paper["deadline_at"]  # tải lại không được thêm giờ
    assert an.post(f"/api/join/{test['code']}/submit").json()["details_visible"] is True


def test_time_runs_out_without_anyone_watching(client, host, phone):
    test = make(client, host)
    act(client, host, test, "open")
    an = phone()
    enter(an, test, "An")
    act(client, host, test, "start")
    skip_countdown(client, test)
    an.get(f"/api/join/{test['code']}/paper")
    reply(an, test, {1: [2]})
    with client.session_factory() as db:
        past = now() - timedelta(minutes=2)
        db.get(QuickTest, test["id"]).ends_at = past
        db.scalar(select(QuickEntry)).deadline_at = past
        db.commit()
        assert quick.settle_overdue(db) == 1
        assert quick.settle_overdue(db) == 0
    after = client.get(f"/api/quick-tests/{test['id']}", headers=host).json()
    assert (after["state"], after["submitted"], after["average"]) == ("ended", 1, "3.33")
    assert enter(phone(), test, "Tới muộn", expect=409)["code"] == "conflict"


def test_extend_gives_everyone_more_time(client, host, phone):
    test = make(client, host)
    act(client, host, test, "open")
    an = phone()
    enter(an, test, "An")
    before = act(client, host, test, "start")
    skip_countdown(client, test)
    an.get(f"/api/join/{test['code']}/paper")
    after = act(client, host, test, "extend", minutes=5)
    assert after["ends_at"] > before["ends_at"]
    assert an.get(f"/api/join/{test['code']}/me").json()["deadline_at"] == after["ends_at"]


def test_same_name_needs_release_to_change_device(client, host, phone):
    test = make(client, host, mode="anytime")
    act(client, host, test, "open")
    old, new, other = phone(), phone(), phone()
    enter(old, test, "Nguyễn An")
    old.get(f"/api/join/{test['code']}/paper")
    reply(old, test, {1: [2]})
    enter(new, test, "nguyễn an", expect=409)
    entry = client.get(f"/api/quick-tests/{test['id']}/entries", headers=host).json()["items"][0]
    client.post(f"/api/quick-tests/{test['id']}/entries/{entry['id']}/release", headers=host)
    enter(new, test, "Nguyễn An")
    assert new.get(f"/api/join/{test['code']}/paper").json()["answers"][0]["choice_ids"] == [2]  # bài làm còn nguyên
    assert old.get(f"/api/join/{test['code']}/me").status_code == 404  # máy cũ hết quyền
    enter(other, test, "Nguyễn An", expect=409)


def test_roster_limits_names(client, host, phone):
    test = make(client, host, mode="anytime", roster=["Nguyễn An", "Trần Bình"])
    act(client, host, test, "open")
    enter(phone(), test, "Người Lạ", expect=422)
    enter(phone(), test, "trần bình")
    names = phone().get(f"/api/join/{test['code']}").json()["roster"]
    assert names == [{"name": "Nguyễn An", "taken": False}, {"name": "Trần Bình", "taken": True}]
    twice = client.post("/api/quick-tests", json={**BASE, "roster": ["An Vy", "an  vy"]}, headers=host)
    assert twice.status_code == 422


def test_room_does_not_open_with_unfinished_questions(client, host):
    draft = [{"kind": "single", "text": "Chưa có đáp án", "options": ["a", "b"]}, {"kind": "short", "text": "Trống"}]
    test = make(client, host, questions=[*QUESTIONS, *draft])
    problem = act(client, host, test, "open", expect=422)
    assert [error["field"] for error in problem["errors"]] == ["questions.3", "questions.4"]
    assert act(client, host, make(client, host, questions=[]), "open", expect=422)
    late = make(client, host, mode="anytime", ends_at=(now() - timedelta(hours=1)).isoformat())
    assert act(client, host, late, "open", expect=422)["errors"][0]["field"] == "ends_at"


def test_exam_is_locked_after_opening_but_key_can_be_fixed(client, host, phone):
    test = make(client, host, mode="anytime")
    act(client, host, test, "open")
    path = f"/api/quick-tests/{test['id']}"
    assert client.put(path, json=BASE, headers=host).status_code == 409
    an = phone()
    enter(an, test, "An")
    an.get(f"/api/join/{test['code']}/paper")
    reply(an, test, {1: [1]})
    assert an.post(f"/api/join/{test['code']}/submit").json()["correct"] == 0
    assert client.put(f"{path}/key", json={"question_id": 1, "answers": [1, 2]}, headers=host).status_code == 422
    assert client.put(f"{path}/key", json={"question_id": 1, "answers": [1]}, headers=host).status_code == 200
    assert an.get(f"/api/join/{test['code']}/result").json()["correct"] == 1


def test_lobby_can_go_back_to_editing(client, host, phone):
    test = make(client, host)
    act(client, host, test, "open")
    enter(phone(), test, "An")
    assert act(client, host, test, "back")["state"] == "draft"
    assert client.put(f"/api/quick-tests/{test['id']}", json={**BASE, "title": "Tên mới"}, headers=host).json()["joined"] == 1
    act(client, host, test, "open")
    act(client, host, test, "start")
    act(client, host, test, "back", expect=409)
    assert client.delete(f"/api/quick-tests/{test['id']}", headers=host).status_code == 409  # đang diễn ra


def test_only_owner_controls_the_room(client, host, make_user, phone):
    test = make(client, host)
    act(client, host, test, "open")
    enter(phone(), test, "An")
    entry = client.get(f"/api/quick-tests/{test['id']}/entries", headers=host).json()["items"][0]["id"]
    stranger = make_user("gv@example.com", "teacher")
    base = f"/api/quick-tests/{test['id']}"
    for method, path in [("get", ""), ("get", "/entries"), ("get", "/stats"), ("get", "/export"), ("post", "/start"), ("post", "/end"),
                         ("post", "/copy"), ("delete", ""), ("delete", f"/entries/{entry}"), ("post", f"/entries/{entry}/release")]:  # fmt: skip
        assert getattr(client, method)(base + path, headers=stranger).status_code == 404, path
    assert client.get("/api/quick-tests", headers=make_user("sv@example.com")).status_code == 403
    other = make(client, stranger)
    assert client.delete(f"/api/quick-tests/{other['id']}/entries/{entry}", headers=stranger).status_code == 404


def test_ticket_only_works_for_its_room(client, host, phone):
    first, second = make(client, host, mode="anytime"), make(client, host, mode="anytime")
    act(client, host, first, "open")
    act(client, host, second, "open")
    an = phone()
    answer = an.post(f"/api/join/{first['code']}", json={"name": "An"})
    cookie = answer.headers["set-cookie"]
    assert "HttpOnly" in cookie and "SameSite=strict" in cookie and f"Path=/api/join/{first['code']}" in cookie
    ticket = an.cookies.get("exam_guest")
    fake = phone().get(f"/api/join/{second['code']}/me", headers={"Cookie": f"exam_guest={ticket}"})
    assert fake.status_code == 404
    evil = an.post(f"/api/join/{first['code']}/submit", headers={"Origin": "https://trang-khac.example"})
    assert evil.status_code == 403


def test_guessing_codes_is_slowed_down(client):
    answers = [client.get(f"/api/join/ZZZZ{n:02d}").status_code for n in range(61)]
    assert answers[0] == 404 and answers[-1] == 429


def test_teacher_reuses_an_existing_exam(client, make_user):
    teacher = make_user("gv@example.com", "teacher")
    course = client.post("/api/courses", json={"name": "Cơ sở dữ liệu"}, headers=teacher).json()["id"]
    ids = [
        client.post(f"/api/courses/{course}/questions", json=body, headers=teacher).json()["id"]
        for body in (
            {"kind": "single", "content": "Khoá chính?", "choices": [{"content": "A"}, {"content": "B", "is_correct": True}]},
            {"kind": "essay", "content": "Trình bày 3NF", "rubric": "Nêu đủ điều kiện"},
        )
    ]
    body = {"title": "Giữa kỳ", "items": [{"question_id": number, "points": 5} for number in ids]}
    exam = client.post(f"/api/courses/{course}/exams", json=body, headers=teacher).json()["id"]
    made = client.post(f"/api/quick-tests/from-exam/{exam}", headers=teacher).json()
    assert [question["answers"] for question in made["questions"]] == [[2]]


def test_export_lists_absent_students(client, host, phone):
    test = make(client, host, mode="anytime", roster=["Nguyễn An", "Trần Bình"])
    act(client, host, test, "open")
    an = phone()
    enter(an, test, "Nguyễn An")
    an.get(f"/api/join/{test['code']}/paper")
    reply(an, test, {1: [2], 3: "=1+1"})
    an.post(f"/api/join/{test['code']}/submit")
    book = load_workbook(BytesIO(client.get(f"/api/quick-tests/{test['id']}/export", headers=host).content))
    rows = list(book.worksheets[0].iter_rows(min_row=5, values_only=True))
    assert rows[0][1:4] == ("Nguyễn An", 3.33, 1) and rows[1][7] == "Vắng"
    assert book.worksheets[1]["D3"].data_type == "s"  # nội dung học sinh gõ không thành công thức


@pytest.mark.parametrize(
    ("given", "expected", "right"),
    [
        ("2.5", "2,5", True), ("2,50", "2.5", True), ("1.234", "1234", True), ("0.125", "125", False), ("-3", "−3", True),
        ("Hà  nội", "Hà Nội", True), ("Hà Nội.", "hà nội", True), ("Ha Noi", "Hà Nội", False), ("1/2", "1/2", True), ("", "0", False),
    ],
)  # fmt: skip
def test_short_answers(given, expected, right):
    question = {"kind": "short", "accepts": [expected], "answers": []}
    assert quick.is_right(question, {"text": given}) is right


def word(build) -> bytes:
    document = Document()
    build(document)
    buffer = BytesIO()
    document.save(buffer)
    return buffer.getvalue()


def test_word_file_marks_the_right_options(client, host):
    def build(document):
        document.add_paragraph("Câu 1. Thủ đô của Việt Nam?")
        line = document.add_paragraph()
        line.add_run("A. Huế   ")
        line.add_run("B").underline = True
        line.add_run(". Hà Nội   C. Đà Nẵng")
        document.add_paragraph("Câu 2. 1 + 1 = ?")
        document.add_paragraph("A. 1")
        red = document.add_paragraph().add_run("B. 2")
        red.font.color.rgb = RGBColor(0xFF, 0, 0)
        table = document.add_table(1, 2)
        table.cell(0, 0).text, table.cell(0, 1).text = "1B", "2B"

    raw = word(build)
    text = wordfile.read_exam(raw).text
    assert "A. Huế   *B. Hà Nội   C. Đà Nẵng" in text and "\nA. 1\n*B. 2\n1B  2B" in text
    sent = client.post("/api/quick-tests/read-file", files={"file": ("de.docx", raw)}, headers=host)
    assert sent.json()["text"] == text
    assert client.post("/api/quick-tests/read-file", files={"file": ("de.docx", b"PK\x03\x04hong")}, headers=host).status_code == 422
    assert client.post("/api/quick-tests/read-file", files={"file": ("de.doc", raw)}, headers=host).status_code == 422


def test_live_room_for_host_only(client, host, make_user):
    test = make(client, host)
    act(client, host, test, "open")
    with client.websocket_connect(f"/api/ws/quick-tests/{test['id']}", headers=host) as socket:
        assert socket.receive_json() == {"type": "hello"}
        enter(TestClient(app), test, "An")
        assert socket.receive_json() == {"type": "entry"}
    with pytest.raises(Exception):
        with client.websocket_connect(f"/api/ws/quick-tests/{test['id']}", headers=make_user("gv@example.com", "teacher")):
            pass
