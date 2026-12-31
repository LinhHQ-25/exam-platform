"""Quyền truy cập, thử trên toàn bộ đường dẫn: người ngoài không bao giờ đọc hay sửa được dữ liệu của người khác.

Đường dẫn mới có mã số trong địa chỉ mà chưa khai ở đây thì bài kiểm thử tự báo lỗi, không thể quên.
"""

import re

import pytest
from fastapi.testclient import TestClient

from app.main import app
from app.models import User
from app.security import open_session
from tests.test_exam_flow import assign, iso, setup  # noqa: F401
from tests.test_pictures import png

PUBLIC = {
    ("post", "/api/auth/register"), ("post", "/api/auth/login"), ("post", "/api/auth/logout"), ("get", "/api/auth/session"),
    ("post", "/api/auth/forgot-password"), ("post", "/api/auth/reset-password"), ("post", "/api/auth/reset-by-link"),
    ("post", "/api/auth/verify-email"), ("post", "/api/auth/resend-code"),
    ("get", "/api/site"), ("get", "/api/samples"), ("get", "/api/samples/{slug}"), ("post", "/api/samples/{slug}/results"),
    ("get", "/api/health"), ("get", "/api/health/db"),
    # Hình câu hỏi thì địa chỉ ngẫu nhiên chính là chìa khoá.
    ("get", "/api/pictures/{picture_id}"),
}  # fmt: skip
ALL = [(method, path) for path, item in app.openapi()["paths"].items() for method in item]
# Học sinh vào phòng kiểm tra nhanh không có tài khoản mà giữ vé riêng của phòng, nên được thử riêng ở cuối tệp.
BY_TICKET = [(method, path) for method, path in ALL if path.startswith("/api/join/")]
# Trang chụp bài trên điện thoại không đăng nhập mà dùng vé đổi từ đường dẫn có chữ ký; cũng thử riêng.
BY_LINK = [(method, path) for method, path in ALL if path.startswith("/api/photo-links")]
OPERATIONS = [operation for operation in ALL if operation not in BY_TICKET + BY_LINK]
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
        "/api/quick-tests/{test_id}": {"title": "Bài bị sửa"},
        "/api/quick-tests/{test_id}/extend": {"minutes": 5},
        "/api/quick-tests/{test_id}/key": {"question_id": 1, "answers": [1]},
        "/api/teacher-requests/{request_id}/reject": {"reason": "Không cho duyệt"},
        "/api/join/{code}/answers/{question_id}": {"choice_ids": [1]},
        "/api/courses/{course_id}/questions/batch": {"questions": [QUESTION]},
        "/api/assignments/{assignment_id}/close": {"collect": True},
        "/api/attempts/{attempt_id}/extend": {"minutes": 5},
        "/api/attempts/{attempt_id}/reopen": {"minutes": 5, "reason": "Bấm nộp nhầm"},
        "/api/admin/users/{user_id}/lock": {"reason": "Tài khoản lạ"},
        "/api/admin/users/{user_id}/role": {"role": "teacher"},
        "/api/courses/{course_id}/practice": {"open": True},
        "/api/questions/{question_id}/practice": {"open": True},
        "/api/practice/{course_id}/answers": {"question_id": world["question_id"], "choice_ids": [1]},
    }


UPLOADS = {
    "/api/courses/{course_id}/questions/import", "/api/courses/{course_id}/documents",
    "/api/attempts/{attempt_id}/answers/{question_id}/photos/{photo_id}", "/api/photo-links/{attempt_id}/{question_id}/photos/{photo_id}",
}  # fmt: skip


@pytest.fixture
def world(client, setup, make_user):  # noqa: F811
    s = setup
    paper = {"file": ("bai-giang.txt", ("Khoá chính xác định duy nhất mỗi bộ. " * 5).encode())}
    document = client.post(f"/api/courses/{s['course']['id']}/documents", files=paper, headers=s["teacher"]).json()
    assignment = assign(client, s, show_result="after_submit", allow_photos=True)
    attempt = client.post(f"/api/assignments/{assignment['id']}/start", headers=s["student"]).json()
    page = f"/api/attempts/{attempt['id']}/answers/{s['essay']['id']}"
    photo = client.put(f"{page}/photos/{'a' * 32}", files={"file": ("trang.png", png())}, headers=s["student"]).json()
    token = client.post(f"{page}/photo-link", headers=s["student"]).json()["token"]
    client.post(f"/api/attempts/{attempt['id']}/submit", headers=s["student"])
    appeal = client.post(
        f"/api/attempts/{attempt['id']}/appeals",
        json={"question_id": s["single"]["id"], "reason": "Xin xem lại điểm câu này"},
        headers=s["student"],
    ).json()
    quick = {"title": "Kiểm tra 15 phút", "questions": [{"kind": "single", "text": "1 + 1 = ?", "options": ["1", "2"], "answers": [2]}]}
    room = client.post("/api/quick-tests", json=quick, headers=s["teacher"]).json()
    client.post(f"/api/quick-tests/{room['id']}/open", headers=s["teacher"])
    TestClient(app).post(f"/api/join/{room['code']}", json={"name": "Học Sinh"})
    entry = client.get(f"/api/quick-tests/{room['id']}/entries", headers=s["teacher"]).json()["items"][0]
    proof = {"files": ("the.png", b"\x89PNG\r\n\x1a\n" + b"0" * 50)}
    asked = client.post(
        "/api/teacher-requests", data={"workplace": "Trường ĐH Khác"}, files=proof, headers=make_user("gs@example.com", "tutor")
    ).json()
    sessions = client.get("/api/auth/sessions", headers=s["student"]).json()["items"]
    me = client.get("/api/auth/me", headers=s["student"]).json()
    return dict(
        teacher=s["teacher"], student=s["student"],
        other_teacher=make_user("gv2@example.com", "teacher", "Trần Văn Khác"),
        other_student=make_user("sv2@example.com", name="Lê Thị Lạ"),
        class_id=s["classroom"]["id"], course_id=s["course"]["id"], question_id=s["single"]["id"], exam_id=s["exam"]["id"],
        assignment_id=assignment["id"], attempt_id=attempt["id"], appeal_id=appeal["id"], document_id=document["id"],
        session_id=sessions[0]["id"], student_id=me["id"], test_id=room["id"], code=room["code"], entry_id=entry["id"],
        request_id=asked["id"], proof_id=asked["proofs"][0]["id"], user_id=me["id"], photo_id=photo["id"], token=token,
        admin=make_admin(client),
    )  # fmt: skip


def make_admin(client) -> dict:
    with client.session_factory() as db:
        user = User(full_name="Quản Trị", email="qt@example.com", password_hash="x", role="admin")
        db.add(user)
        db.flush()
        token = open_session(db, user)
        db.commit()
    return {"Authorization": f"Bearer {token}"}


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


def test_admin_manages_accounts_but_not_teaching(client, world):
    """Quản trị viên không đọc được đề, bài làm hay điểm của bất kỳ lớp nào."""
    for method, path in OPERATIONS:
        if (method, path) in PUBLIC or "{" not in path or "{slug}" in path or path.startswith(("/api/admin/", "/api/teacher-requests/")):
            continue
        response = call(client, world, method, path, world["admin"])
        assert response.status_code in (403, 404), f"{method} {path}: {response.status_code}"


def snapshot(client, world) -> list:
    paths = ("classes/{class_id}", "courses/{course_id}", "questions/{question_id}", "exams/{exam_id}",
             "assignments/{assignment_id}", "attempts/{attempt_id}/review", "attempts/{attempt_id}/history",
             "quick-tests/{test_id}/entries", "quick-tests/{test_id}/stats")  # fmt: skip
    found = [client.get(f"/api/{path.format(**world)}", headers=world["teacher"]) for path in paths]
    assert all(response.status_code == 200 for response in found)
    return [response.json() for response in found]


def test_lists_only_contain_own_records(client, world):
    for path in ("classes", "courses", "exams", "assignments", "appeals", "notices", "quick-tests"):
        assert client.get(f"/api/{path}", headers=world["other_teacher"]).json() == {"items": [], "total": 0}, path
    for path in ("classes", "assignments", "appeals", "notices", "review", "practice"):
        assert client.get(f"/api/{path}", headers=world["other_student"]).json() == {"items": [], "total": 0}, path


def test_student_cannot_read_answers_during_the_exam(client, world, setup):  # noqa: F811
    s = setup
    assignment = assign(client, s, opens_at=iso(-5))
    started = client.post(f"/api/assignments/{assignment['id']}/start", headers=s["student"])
    for leak in ("is_correct", "explanation", "rubric"):
        assert leak not in started.text


def test_quick_room_without_a_ticket_shows_nothing(client, world):
    """Biết mã phòng chỉ xem được tên bài và xin vào; đăng nhập bằng tài khoản khác cũng không thay được vé."""
    client.post(f"/api/quick-tests/{world['test_id']}/start", headers=world["teacher"])
    assert len(BY_TICKET) == 8
    for method, path in BY_TICKET:
        if path == "/api/join/{code}":
            continue
        for who in ({}, world["student"], world["other_teacher"]):
            assert call(client, world | {"question_id": 1}, method, path, who).status_code in (404, 409), f"{method} {path}"


def test_photo_ticket_is_the_only_key(client, world):
    """Không có vé, hoặc vé sai chữ ký, thì đăng nhập bằng tài khoản nào cũng không mở được. Bài đã nộp thì vé đúng cũng hết tác dụng."""
    assert len(BY_LINK) == 5
    place = world | {"question_id": int(world["token"].split("-")[1])}
    for method, path in BY_LINK:
        forged = {"Cookie": f"exam_photos={world['token'][:-1]}~"}
        for who in ({}, world["student"], world["teacher"], world["admin"], forged, world["student"] | forged):
            body = {"json": {"token": world["token"][:-1] + "~"}} if path == "/api/photo-links" else None
            response = client.post(path, headers=who, **body) if body else call(client, place, method, path, who)
            assert response.status_code == 404, f"{method} {path}"
        if path == "/api/photo-links":
            assert client.post(path, json={"token": world["token"]}).status_code == 409
        else:
            assert call(client, place, method, path, {"Cookie": f"exam_photos={world['token']}"}).status_code == 409, f"{method} {path}"
