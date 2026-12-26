"""Quyền truy cập, thử trên toàn bộ đường dẫn: người ngoài không bao giờ đọc hay sửa được dữ liệu của người khác.

Đường dẫn mới có mã số trong địa chỉ mà chưa khai ở đây thì bài kiểm thử tự báo lỗi, không thể quên.
"""

import re

import pytest

from app.main import app
from tests.test_exam_flow import assign, iso, setup  # noqa: F401

PUBLIC = {
    ("post", "/api/auth/register"), ("post", "/api/auth/login"), ("post", "/api/auth/logout"), ("get", "/api/auth/session"),
    ("post", "/api/auth/forgot-password"), ("post", "/api/auth/reset-password"),
    ("get", "/api/site"), ("get", "/api/samples"), ("get", "/api/samples/{slug}"), ("post", "/api/samples/{slug}/results"),
    ("get", "/api/health"), ("get", "/api/health/db"),
}  # fmt: skip
OPERATIONS = [(method, path) for path, item in app.openapi()["paths"].items() for method in item]
QUESTION = {"kind": "single", "content": "Câu?", "choices": [{"content": "A", "is_correct": True}, {"content": "B"}]}


def bodies(world: dict) -> dict:
    """Nội dung hợp lệ cho từng đường dẫn, để lỗi nhận được là do quyền chứ không phải do nhập sai."""
    exam = {"title": "Đề của người khác", "items": [{"question_id": world["question_id"], "points": 1}]}
    return {
        "/api/classes/{class_id}": {"name": "Lớp bị sửa"},
        "/api/courses/{course_id}": {"name": "Học phần bị sửa"},
        "/api/courses/{course_id}/questions": QUESTION,
        "/api/questions/{question_id}": QUESTION,
        "/api/courses/{course_id}/exams": exam,
        "/api/exams/{exam_id}": exam,
        "/api/courses/{course_id}/exams/pick": {"rules": [{"count": 1}]},
        "/api/assignments/{assignment_id}": {"title": "Bài bị sửa"},
        "/api/attempts/{attempt_id}/answers/{question_id}": {"choice_ids": []},
        "/api/attempts/{attempt_id}/events": {"kind": "paste"},
        "/api/attempts/{attempt_id}/answers/{question_id}/grade": {"points": 1},
        "/api/attempts/{attempt_id}/appeals": {"question_id": world["question_id"], "reason": "Xin xem lại điểm câu này"},
        "/api/appeals/{appeal_id}/resolve": {"points": 1, "reply": "Đã xem lại bài"},
        "/api/assignments/{assignment_id}/integrity/review": {"first_id": world["attempt_id"], "verdict": "cleared"},
        "/api/courses/{course_id}/questions/generate": {"count": 1},
    }


UPLOADS = {"/api/courses/{course_id}/questions/import", "/api/courses/{course_id}/documents"}


@pytest.fixture
def world(client, setup, make_user):  # noqa: F811
    s = setup
    paper = {"file": ("bai-giang.txt", ("Khoá chính xác định duy nhất mỗi bộ. " * 5).encode())}
    document = client.post(f"/api/courses/{s['course']['id']}/documents", files=paper, headers=s["teacher"]).json()
    assignment = assign(client, s, show_result="after_submit")
    attempt = client.post(f"/api/assignments/{assignment['id']}/start", headers=s["student"]).json()
    client.post(f"/api/attempts/{attempt['id']}/submit", headers=s["student"])
    appeal = client.post(
        f"/api/attempts/{attempt['id']}/appeals",
        json={"question_id": s["single"]["id"], "reason": "Xin xem lại điểm câu này"},
        headers=s["student"],
    ).json()
    sessions = client.get("/api/auth/sessions", headers=s["student"]).json()["items"]
    me = client.get("/api/auth/me", headers=s["student"]).json()
    return dict(
        teacher=s["teacher"], student=s["student"],
        other_teacher=make_user("gv2@example.com", "teacher", "Trần Văn Khác"),
        other_student=make_user("sv2@example.com", name="Lê Thị Lạ"),
        class_id=s["classroom"]["id"], course_id=s["course"]["id"], question_id=s["single"]["id"], exam_id=s["exam"]["id"],
        assignment_id=assignment["id"], attempt_id=attempt["id"], appeal_id=appeal["id"], document_id=document["id"],
        session_id=sessions[0]["id"], student_id=me["id"],
    )  # fmt: skip


def call(client, world, method: str, path: str, headers: dict):
    url = re.sub(r"{(\w+)}", lambda match: str(world[match.group(1)]), path)
    if path == "/api/assignments/{assignment_id}/compare":
        url += f"?first={world['attempt_id']}&second={world['attempt_id'] + 1}"
    options = {"headers": headers}
    if method in ("post", "put", "patch"):
        if path in UPLOADS:
            options["files"] = {"file": ("a.txt", b"x" * 100)}
        elif path in bodies(world):
            options["json"] = bodies(world)[path]
    return client.request(method.upper(), url, **options)


def test_every_private_operation_needs_a_session(client, world):
    for method, path in OPERATIONS:
        if (method, path) in PUBLIC or "{slug}" in path:
            continue
        assert call(client, world, method, path, {}).status_code == 401, f"{method} {path}"


def test_strangers_never_reach_other_peoples_records(client, world):
    before = snapshot(client, world)
    for who in ("other_teacher", "other_student"):
        for method, path in OPERATIONS:
            if (method, path) in PUBLIC or "{" not in path or "{slug}" in path:
                continue
            response = call(client, world, method, path, world[who])
            # 403: sai vai trò. 404: đúng vai trò nhưng không phải dữ liệu của mình, và không được biết là nó tồn tại.
            assert response.status_code in (403, 404), f"{who} {method} {path}: {response.status_code} {response.text[:200]}"
    assert snapshot(client, world) == before


def snapshot(client, world) -> list:
    paths = ("classes/{class_id}", "courses/{course_id}", "questions/{question_id}", "exams/{exam_id}",
             "assignments/{assignment_id}", "attempts/{attempt_id}/review", "attempts/{attempt_id}/history")  # fmt: skip
    found = [client.get(f"/api/{path.format(**world)}", headers=world["teacher"]) for path in paths]
    assert all(response.status_code == 200 for response in found)
    return [response.json() for response in found]


def test_lists_only_contain_own_records(client, world):
    for path in ("classes", "courses", "exams", "assignments", "appeals", "notices"):
        assert client.get(f"/api/{path}", headers=world["other_teacher"]).json() == {"items": [], "total": 0}, path
    for path in ("classes", "assignments", "appeals", "notices", "review"):
        assert client.get(f"/api/{path}", headers=world["other_student"]).json() == {"items": [], "total": 0}, path


def test_student_cannot_read_answers_during_the_exam(client, world, setup):  # noqa: F811
    s = setup
    assignment = assign(client, s, opens_at=iso(-5))
    started = client.post(f"/api/assignments/{assignment['id']}/start", headers=s["student"])
    for leak in ("is_correct", "explanation", "rubric"):
        assert leak not in started.text
