import os

import pytest
from fastapi.testclient import TestClient
from sqlalchemy import create_engine
from sqlalchemy.orm import sessionmaker
from sqlalchemy.pool import StaticPool

# Không đọc .env: máy đang dùng thật có mật khẩu Gmail và khoá AI, kiểm thử mà đọc thì sẽ gửi thư thật và gọi AI thật.
os.environ["PYTHON_DOTENV_DISABLED"] = "1"
os.environ.setdefault("TEACHER_CODE", "ma-giao-vien-thu")
os.environ.setdefault("SECRET_KEY", "khoa-chi-dung-cho-kiem-thu-0123456789")
os.environ.setdefault("DATABASE_URL", "sqlite://")
for name in ("AI_PROVIDER", "SMTP_HOST", "PUBLIC_URL", "CONTACT_EMAIL"):
    os.environ[name] = ""
os.environ["DISABLE_WORKER"] = "1"

from app import mailer, ratelimit  # noqa: E402
from app.database import Base, enforce_links, get_db  # noqa: E402
from app.main import app  # noqa: E402


def no_real_mail():
    raise RuntimeError("Kiểm thử không được nối tới máy chủ thư thật")


mailer.connect = no_real_mail  # bài nào cần gửi thư thì tự thay bằng máy chủ giả


def pytest_configure(config):
    config.addinivalue_line("markers", "postgres: chỉ chạy khi có TEST_DATABASE_URL (PostgreSQL)")


def pytest_collection_modifyitems(items):
    if not os.environ.get("TEST_DATABASE_URL"):
        skip = pytest.mark.skip(reason="cần PostgreSQL, đặt TEST_DATABASE_URL")
        for item in items:
            if "postgres" in item.keywords:
                item.add_marker(skip)


@pytest.fixture
def client():
    # Mặc định dùng database tạm trong bộ nhớ, không đụng tới dữ liệu thật.
    # CI đặt TEST_DATABASE_URL để chạy cùng bộ kiểm thử trên PostgreSQL. Database đó bị xoá sạch sau mỗi bài.
    url = os.environ.get("TEST_DATABASE_URL")
    if url:
        engine = create_engine(url)
        Base.metadata.drop_all(engine)
    else:
        engine = enforce_links(create_engine("sqlite://", connect_args={"check_same_thread": False}, poolclass=StaticPool))
    Base.metadata.create_all(engine)
    session = sessionmaker(bind=engine)

    def override_get_db():
        with session() as db:
            yield db

    ratelimit.reset_all()
    app.dependency_overrides[get_db] = override_get_db
    test_client = TestClient(app)
    test_client.session_factory = session
    yield test_client
    app.dependency_overrides.clear()
    engine.dispose()


@pytest.fixture
def make_user(client):
    def make(email: str, role: str = "student", name: str = "Người Dùng Thử") -> dict:
        body = {"full_name": name, "email": email, "password": "matkhau-thu-123", "role": role}
        if role == "teacher":
            body["teacher_code"] = os.environ["TEACHER_CODE"]
        assert client.post("/api/auth/register", json=body).status_code == 201
        token = client.post("/api/auth/login", data={"username": email, "password": body["password"]}).json()
        client.cookies.clear()  # mỗi người dùng thử được phân biệt bằng header, không dùng chung cookie
        return {"Authorization": f"Bearer {token['access_token']}"}

    return make
