from fastapi import Depends

from app.main import app
from app.security import require_role

STUDENT = {"full_name": "Hoc Sinh Thu", "email": "hocsinh@example.com", "password": "matkhau-thu-123"}


@app.get("/api/_test/teacher-only")
def teacher_only(user=Depends(require_role("teacher"))):
    return {"ok": True}


def login(client, password=STUDENT["password"]):
    return client.post("/api/auth/login", data={"username": STUDENT["email"], "password": password})


def auth_header(client):
    client.post("/api/auth/register", json=STUDENT)
    token = login(client).json()["access_token"]
    client.cookies.clear()
    return {"Authorization": f"Bearer {token}"}


def test_register_hides_password_and_rejects_duplicate(client):
    first = client.post("/api/auth/register", json=STUDENT)
    assert first.status_code == 201
    assert "password_hash" not in first.json()
    assert client.post("/api/auth/register", json=STUDENT).status_code == 409


def test_login_and_me(client):
    header = auth_header(client)
    assert client.get("/api/auth/me", headers=header).json()["email"] == STUDENT["email"]
    assert login(client, "sai-mat-khau").status_code == 401
    client.cookies.clear()
    assert client.get("/api/auth/me").status_code == 401


def test_student_cannot_use_teacher_route(client):
    assert client.get("/api/_test/teacher-only", headers=auth_header(client)).status_code == 403


def test_teacher_needs_code(client):
    response = client.post("/api/auth/register", json={**STUDENT, "role": "teacher", "teacher_code": "sai"})
    assert response.status_code == 403


def test_change_password(client):
    header = auth_header(client)
    body = {"current_password": STUDENT["password"], "new_password": "mat-khau-moi-456"}
    assert client.post("/api/auth/change-password", json=body, headers=header).status_code == 204
    assert login(client).status_code == 401
    assert login(client, "mat-khau-moi-456").status_code == 200


def test_frontend_routes_do_not_hide_api_errors(client):
    assert client.get("/api/khong-co").status_code == 404
