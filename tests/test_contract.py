"""Hợp đồng API: mọi đường dẫn cùng một kiểu vào, ra và báo lỗi. Thêm đường dẫn mới lệch chuẩn thì bài này đỏ."""

import pytest

from app import contract
from app.main import app
from tests.test_exam_flow import assign, setup  # noqa: F401

SPEC = app.openapi()
OPERATIONS = [
    (method, path, op) for path, item in SPEC["paths"].items() for method, op in item.items() if "_test" not in path
]
FILES = {
    "/api/questions/import-template", "/api/assignments/{assignment_id}/export", "/api/quick-tests/{test_id}/export",
    "/api/teacher-requests/{request_id}/proofs/{proof_id}", "/api/account/data", "/api/pictures/{picture_id}",
    "/api/attempts/{attempt_id}/photos/{photo_id}", "/api/photo-links/{attempt_id}/{question_id}/photos/{photo_id}",
}  # fmt: skip
PROBLEM = {"type", "title", "status", "detail", "code", "errors", "request_id"}


def schema_of(operation: dict, code: str) -> dict:
    return operation["responses"][code].get("content", {}).get("application/json", {}).get("schema", {})


def success(operation: dict) -> str:
    return next(code for code in operation["responses"] if code.startswith("2"))


@pytest.mark.parametrize("method,path,operation", OPERATIONS, ids=lambda value: value if isinstance(value, str) else "")
def test_every_operation_follows_the_contract(method, path, operation):
    code = success(operation)
    if path in FILES:
        return
    if method == "delete":
        assert code == "204"
    if code == "204":
        assert "content" not in operation["responses"]["204"]
        return
    schema = schema_of(operation, code)
    assert "$ref" in schema, "phải khai báo response_model; danh sách dùng Page[...] chứ không trả mảng trần"
    name = schema["$ref"].rsplit("/", 1)[-1]
    if name.startswith("Page_"):
        assert set(SPEC["components"]["schemas"][name]["properties"]) == {"items", "total"}
    if not path.startswith("/api/health"):
        assert "Problem" in str(operation["responses"]["422"])


def test_every_json_input_rejects_unknown_fields():
    for method, path, operation in OPERATIONS:
        content = operation.get("requestBody", {}).get("content", {})
        if "application/json" not in content:
            continue
        name = content["application/json"]["schema"]["$ref"].rsplit("/", 1)[-1]
        assert SPEC["components"]["schemas"][name].get("additionalProperties") is False, f"{method} {path}: {name}"


def test_errors_share_one_shape(client, setup):  # noqa: F811
    s = setup
    calls = {
        401: client.get("/api/classes"),
        403: client.post("/api/classes", json={}, headers=s["student"]),
        404: client.get("/api/classes/999", headers=s["teacher"]),
        405: client.put("/api/classes", headers=s["teacher"]),
        409: client.post("/api/classes/join", json={"code": s["classroom"]["code"]}, headers=s["student"]),
        422: client.post("/api/classes", json={"name": "", "la": 1}, headers=s["teacher"]),
    }
    calls["404 ngoài API"] = client.get("/api/khong-co")
    for status, response in calls.items():
        body = response.json()
        assert set(body) == PROBLEM, status
        assert response.headers["content-type"] == "application/problem+json"
        assert body["status"] == response.status_code and body["request_id"] == response.headers["x-request-id"]
        assert body["detail"] and body["detail"][0].isupper()
    errors = {item["field"]: item["message"] for item in calls[422].json()["errors"]}
    assert errors["name"] == "Cần ít nhất 1 ký tự." and errors["la"] == "Trường này không có trong API."
    assert errors["term"] == "Chưa điền thông tin này."


def test_values_the_database_cannot_hold_are_input_errors(client, setup):  # noqa: F811
    s = setup
    for path in ("/api/classes/99999999999999999999", "/api/classes/0", "/api/exams?course_id=2147483648", "/api/classes/abc"):
        assert client.get(path, headers=s["teacher"]).status_code == 422, path
    for name in ("Lớp\x00A", "a" * 101):
        body = {"name": name, "term": 1, "school_year": "2026-2027"}
        assert client.post("/api/classes", json=body, headers=s["teacher"]).status_code == 422
    # Hai đường này nhận chữ ngoài JSON nên phải dựa vào lớp bắt lỗi của database.
    assert client.post("/api/auth/login", data={"username": "a\x00", "password": "x"}).status_code in (401, 422)
    assert client.get("/api/courses/1/questions?q=%00", headers=s["teacher"]).status_code in (200, 404, 422)
    broken = client.post("/api/classes", content=b"{khong phai json", headers={**s["teacher"], "content-type": "application/json"})
    assert broken.status_code == 422 and broken.json()["errors"][0]["message"] == "Nội dung gửi lên không phải JSON hợp lệ."


def test_long_lists_are_paged(client, setup):  # noqa: F811
    s = setup
    for number in range(5):
        assign(client, s, title=f"Bài số {number}")
    page = client.get("/api/assignments?limit=2&offset=2", headers=s["student"]).json()
    assert page["total"] == 5 and len(page["items"]) == 2
    rest = client.get("/api/assignments?limit=2&offset=4", headers=s["student"]).json()
    seen = {item["id"] for item in client.get("/api/assignments", headers=s["student"]).json()["items"]}
    assert len(rest["items"]) == 1 and len(seen) == 5
    assert client.get("/api/assignments?limit=1000", headers=s["student"]).status_code == 422


def test_frontend_types_match_the_server():
    text = contract.build()[contract.TYPES]
    current = contract.TYPES.read_text(encoding="utf-8").replace("\r\n", "\n")
    assert current == text, "API đã đổi. Chạy: python -m app.contract"
