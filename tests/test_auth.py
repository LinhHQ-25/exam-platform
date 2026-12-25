import pytest
from fastapi import Depends
from fastapi.testclient import TestClient
from sqlalchemy import create_engine
from sqlalchemy.orm import sessionmaker
from sqlalchemy.pool import StaticPool

from app.database import Base, get_db
from app.main import app
from app.security import require_role

STUDENT = {"full_name": "Hoc Sinh Thu", "email": "hocsinh@example.com", "password": "matkhau-thu-123"}


@app.get("/_test/teacher-only")
def teacher_only(user=Depends(require_role("teacher"))):
    return {"ok": True}


@pytest.fixture
def client():
    # Database tam trong bo nho, khong dung toi du lieu that
    engine = create_engine("sqlite://", connect_args={"check_same_thread": False}, poolclass=StaticPool)
    Base.metadata.create_all(engine)
    session = sessionmaker(bind=engine)

    def override_get_db():
        with session() as db:
            yield db

    app.dependency_overrides[get_db] = override_get_db
    yield TestClient(app)
    app.dependency_overrides.clear()


def login(client, password=STUDENT["password"]):
    return client.post("/auth/login", data={"username": STUDENT["email"], "password": password})


def auth_header(client):
    client.post("/auth/register", json=STUDENT)
    return {"Authorization": f"Bearer {login(client).json()['access_token']}"}


def test_register_hides_password_and_rejects_duplicate(client):
    first = client.post("/auth/register", json=STUDENT)
    assert first.status_code == 201
    assert "password_hash" not in first.json()
    assert client.post("/auth/register", json=STUDENT).status_code == 409


def test_login_and_me(client):
    header = auth_header(client)
    assert client.get("/auth/me", headers=header).json()["email"] == STUDENT["email"]
    assert login(client, "sai-mat-khau").status_code == 401
    assert client.get("/auth/me").status_code == 401


def test_student_cannot_use_teacher_route(client):
    assert client.get("/_test/teacher-only", headers=auth_header(client)).status_code == 403


def test_teacher_needs_code(client):
    response = client.post("/auth/register", json={**STUDENT, "role": "teacher", "teacher_code": "sai"})
    assert response.status_code == 403


def test_change_password(client):
    header = auth_header(client)
    body = {"current_password": STUDENT["password"], "new_password": "mat-khau-moi-456"}
    assert client.post("/auth/change-password", json=body, headers=header).status_code == 204
    assert login(client).status_code == 401
    assert login(client, "mat-khau-moi-456").status_code == 200
