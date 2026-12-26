from io import BytesIO

import pytest
from openpyxl import load_workbook

from tests.test_exam_flow import assign, iso, setup  # noqa: F401


def right(question) -> list[int]:
    return [choice["id"] for choice in question["choices"] if choice["is_correct"]]


def wrong(question) -> list[int]:
    return [next(choice["id"] for choice in question["choices"] if not choice["is_correct"])]


def take(client, s, assignment, student, single=True, multiple=True, essay=None):
    """Một sinh viên làm trọn bài: đúng hay sai từng câu trắc nghiệm, và điểm câu tự luận nếu đã chấm."""
    attempt = client.post(f"/api/assignments/{assignment['id']}/start", headers=student).json()
    base = f"/api/attempts/{attempt['id']}/answers"
    for key, ok in (("single", single), ("multiple", multiple)):
        choice_ids = right(s[key]) if ok else wrong(s[key])
        assert client.put(f"{base}/{s[key]['id']}", json={"choice_ids": choice_ids}, headers=student).status_code == 200
    client.put(f"{base}/{s['essay']['id']}", json={"text": "Đạt 2NF, không có phụ thuộc bắc cầu."}, headers=student)
    assert client.post(f"/api/attempts/{attempt['id']}/submit", headers=student).status_code == 200
    if essay is not None:
        url = f"{base}/{s['essay']['id']}/grade"
        assert client.put(url, json={"points": essay}, headers=s["teacher"]).status_code == 200
    return attempt["id"]


@pytest.fixture
def join(client, make_user):
    def make(s, count):
        headers = []
        for index in range(count):
            student = make_user(f"sv{index}@example.com", name=f"Sinh Viên {index}")
            client.post("/api/classes/join", json={"code": s["classroom"]["code"]}, headers=student)
            headers.append(student)
        return headers

    return make


def test_stats_on_small_class(client, setup, join):  # noqa: F811
    s = setup
    assignment = assign(client, s)
    url = f"/api/assignments/{assignment['id']}/stats"
    empty = client.get(url, headers=s["teacher"]).json()
    assert empty["submitted"] == 0 and empty["mean"] is None and empty["questions"][0]["ease"] is None

    first, second = join(s, 2)
    take(client, s, assignment, first, essay=5)  # 10 điểm
    take(client, s, assignment, second, single=False)  # câu tự luận chưa chấm
    stats = client.get(url, headers=s["teacher"]).json()
    assert stats["submitted"] == 2 and stats["scored"] == 1
    assert stats["mean"] == 10 and stats["histogram"][9] == 1
    single = stats["questions"][0]
    assert single["ease"] == 0.5 and single["discrimination"] is None and single["flags"] == []
    assert sum(choice["count"] for choice in single["choices"]) == 2
    assert stats["questions"][2]["answered"] == 1  # chỉ tính câu tự luận đã chấm
    assert client.get(url, headers=first).status_code == 403


def test_stats_flags_bad_question(client, setup, join):  # noqa: F811
    s = setup
    assignment = assign(client, s)
    # Nhóm giỏi làm sai câu một đáp án, nhóm yếu lại làm đúng: dấu hiệu đáp án có vấn đề.
    for index, student in enumerate(join(s, 12)):
        good = index < 7
        take(client, s, assignment, student, single=not good, multiple=good, essay=5 if good else 1)
    stats = client.get(f"/api/assignments/{assignment['id']}/stats", headers=s["teacher"]).json()
    single, multiple, essay = stats["questions"]
    assert single["discrimination"] == -1
    assert [flag["code"] for flag in single["flags"]] == ["negative", "distractor"]
    assert multiple["discrimination"] == 1 and multiple["flags"] == []
    assert essay["discrimination"] == 0.8
    assert stats["reliability"] is not None
    assert stats["pass_count"] == 7  # nhóm giỏi 8 điểm, nhóm yếu 3 điểm
    assert sum(stats["histogram"]) == 12 and stats["histogram"][8] == 7 and stats["histogram"][3] == 5
    assert [chapter["chapter"] for chapter in stats["chapters"]] == ["Chương 2", "Chương 3", "Chương 4"]

    exported = client.get(f"/api/assignments/{assignment['id']}/export", headers=s["teacher"])
    sheet = load_workbook(BytesIO(exported.content))["Phân tích câu hỏi"]
    assert sheet["G2"].value == -1 and "kiểm tra lại đáp án" in sheet["I2"].value


def test_appeal_flow_changes_score(client, setup, make_user):  # noqa: F811
    s = setup
    assignment = assign(client, s, show_result="after_submit")
    attempt_id = take(client, s, assignment, s["student"], essay=3)  # 8 điểm
    url = f"/api/attempts/{attempt_id}/appeals"
    body = {"question_id": s["essay"]["id"], "reason": "Em đã nêu đủ hai ý trong barem."}

    assert client.post(url, json={**body, "reason": "ngắn"}, headers=s["student"]).status_code == 422
    assert client.post(url, json={**body, "reason": " " * 20}, headers=s["student"]).status_code == 422
    stranger = make_user("la@example.com")
    assert client.post(url, json=body, headers=stranger).status_code == 404
    created = client.post(url, json=body, headers=s["student"])
    assert created.status_code == 201, created.text
    appeal = created.json()
    assert appeal["old_points"] == "3.00" and appeal["status"] == "open"
    assert client.post(url, json=body, headers=s["student"]).status_code == 409

    listed = client.get("/api/appeals", headers=s["teacher"]).json()["items"]
    assert listed[0]["student_name"] == "Hồ Quang Linh" and listed[0]["position"] == 3
    assert client.get("/api/appeals", headers=stranger).json()["items"] == []
    assert client.get(f"/api/assignments/{assignment['id']}", headers=s["teacher"]).json()["open_appeals"] == 1
    assert client.get("/api/notices", headers=s["teacher"]).json()["items"][0]["kind"] == "appeal"

    resolve = f"/api/appeals/{appeal['id']}/resolve"
    assert client.post(resolve, json={"points": 4.5, "reply": "Đã cộng ý 2."}, headers=s["student"]).status_code == 403
    other = make_user("gv2@example.com", "teacher")
    assert client.post(resolve, json={"points": 4.5, "reply": "Đã cộng ý 2."}, headers=other).status_code == 404
    over = client.post(resolve, json={"points": 6, "reply": "Đã cộng ý 2."}, headers=s["teacher"])
    assert over.status_code == 422 and over.json()["detail"] == "Câu này tối đa 5 điểm."
    done = client.post(resolve, json={"points": 4.5, "reply": "Đã cộng ý 2."}, headers=s["teacher"]).json()
    assert done["status"] == "resolved" and done["new_points"] == "4.50"
    assert client.post(resolve, json={"points": 5, "reply": "Lần hai."}, headers=s["teacher"]).status_code == 409
    assert client.delete(f"/api/appeals/{appeal['id']}", headers=s["student"]).status_code == 409

    result = client.get(f"/api/attempts/{attempt_id}/result", headers=s["student"]).json()
    assert result["score"] == "9.50"
    essay = next(question for question in result["questions"] if question["kind"] == "essay")
    assert essay["appeal"]["reply"] == "Đã cộng ý 2."
    titles = [notice["title"] for notice in client.get("/api/notices", headers=s["student"]).json()["items"]]
    assert titles == ["Phúc khảo: điểm đã được điều chỉnh", "Đã có điểm: 9,5"]


def test_appeal_on_choice_question_and_withdraw(client, setup):  # noqa: F811
    s = setup
    assignment = assign(client, s, show_result="after_submit")
    attempt_id = take(client, s, assignment, s["student"], single=False)
    url = f"/api/attempts/{attempt_id}/appeals"
    waiting = client.post(url, json={"question_id": s["essay"]["id"], "reason": "Câu này chưa có điểm."}, headers=s["student"])
    assert waiting.status_code == 409

    body = {"question_id": s["single"]["id"], "reason": "Đáp án của em cũng đúng theo giáo trình."}
    appeal = client.post(url, json=body, headers=s["student"]).json()
    assert client.delete(f"/api/appeals/{appeal['id']}", headers=s["student"]).status_code == 204
    appeal = client.post(url, json=body, headers=s["student"]).json()
    client.post(f"/api/appeals/{appeal['id']}/resolve", json={"points": 2, "reply": "Chấp nhận đáp án."}, headers=s["teacher"])
    review = client.get(f"/api/attempts/{attempt_id}/review", headers=s["teacher"]).json()
    assert review["answers"][0]["earned"] == "2.00" and review["score"] == "5.00"


def test_appeal_needs_published_result(client, setup):  # noqa: F811
    s = setup
    assignment = assign(client, s, show_result="after_close")
    attempt_id = take(client, s, assignment, s["student"], essay=3)
    url = f"/api/attempts/{attempt_id}/appeals"
    body = {"question_id": s["essay"]["id"], "reason": "Em đã nêu đủ hai ý trong barem."}
    assert client.post(url, json=body, headers=s["student"]).status_code == 409
    closed = {"opens_at": iso(-60), "closes_at": iso(-1)}
    client.patch(f"/api/assignments/{assignment['id']}", json=closed, headers=s["teacher"])
    assert client.post(url, json=body, headers=s["student"]).status_code == 201
    # Giảng viên ẩn kết quả thì điểm trong yêu cầu cũng không còn hiện.
    client.patch(f"/api/assignments/{assignment['id']}", json={"show_result": "never"}, headers=s["teacher"])
    assert client.get("/api/appeals", headers=s["student"]).json()["items"] == []
