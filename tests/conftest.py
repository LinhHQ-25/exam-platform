import os

import pytest
from fastapi.testclient import TestClient
from sqlalchemy import create_engine
from sqlalchemy.orm import sessionmaker
from sqlalchemy.pool import StaticPool

os.environ.setdefault("TEACHER_CODE", "ma-giao-vien-thu")

from app.database import Base, get_db  # noqa: E402
from app.main import app  # noqa: E402


@pytest.fixture
def client():
    # Database tạm trong bộ nhớ, không đụng tới dữ liệu thật.
    engine = create_engine("sqlite://", connect_args={"check_same_thread": False}, poolclass=StaticPool)
    Base.metadata.create_all(engine)
    session = sessionmaker(bind=engine)

    def override_get_db():
        with session() as db:
            yield db

    app.dependency_overrides[get_db] = override_get_db
    yield TestClient(app)
    app.dependency_overrides.clear()


@pytest.fixture
def make_user(client):
    def make(email: str, role: str = "student", name: str = "Người Dùng Thử") -> dict:
        body = {"full_name": name, "email": email, "password": "matkhau-thu-123", "role": role}
        if role == "teacher":
            body["teacher_code"] = os.environ["TEACHER_CODE"]
        assert client.post("/api/auth/register", json=body).status_code == 201
        token = client.post("/api/auth/login", data={"username": email, "password": body["password"]}).json()
        return {"Authorization": f"Bearer {token['access_token']}"}

    return make
