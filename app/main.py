import os
from contextlib import asynccontextmanager
from pathlib import Path

from fastapi import FastAPI, Request
from pydantic import BaseModel
from sqlalchemy import text
from sqlalchemy.exc import IntegrityError
from starlette.exceptions import HTTPException as StarletteHTTPException

from app import api, mailer, migrations, samples, static
from app import models  # noqa: F401  (đăng ký các bảng với Base)
from app.database import SessionLocal, engine
from app.middleware import SecurityMiddleware
from app.realtime import Bridge, hub
from app.routers import (
    account,
    admin,
    appeals,
    assignments,
    attempts,
    auth,
    classes,
    courses,
    documents,
    exams,
    integrity,
    join,
    live,
    notices,
    photos,
    pictures,
    practice,
    questions,
    quick,
    review,
    site,
    teacher_requests,
)
from app.worker import Worker

FRONTEND_DIR = Path(__file__).resolve().parent.parent / "frontend" / "dist"


@asynccontextmanager
async def lifespan(app: FastAPI):
    migrations.upgrade(engine)
    with SessionLocal() as db:
        try:
            samples.seed(db)
        except IntegrityError:
            db.rollback()  # tiến trình khác vừa nạp xong
    bridge = Bridge(engine, hub) if engine.dialect.name == "postgresql" else None
    if bridge:
        bridge.start()
    worker = Worker(SessionLocal) if os.environ.get("DISABLE_WORKER") != "1" else None
    if worker:
        worker.start()
    yield
    if worker:
        worker.stop()
    if bridge:
        bridge.stop()
    mailer.postman.finish()


# Trang tài liệu API nạp mã từ CDN bên ngoài, nên mặc định chỉ mở khi chạy trên máy (không đặt DATABASE_URL).
SHOW_DOCS = os.environ.get("API_DOCS", "0" if os.environ.get("DATABASE_URL") else "1") == "1"
app = FastAPI(
    title="Exam Platform",
    lifespan=lifespan,
    docs_url="/api/docs" if SHOW_DOCS else None,
    redoc_url=None,
    openapi_url="/api/openapi.json" if SHOW_DOCS else None,
)
app.add_middleware(SecurityMiddleware)
api.install(app)
ROUTERS = (
    auth, account, teacher_requests, admin, site, pictures, classes, courses, questions, exams, assignments, attempts, photos, appeals, integrity, documents, review, practice,
    quick, join, notices, live,
)  # fmt: skip
for module in ROUTERS:
    app.include_router(module.router, prefix="/api", responses=api.ERRORS)


class Health(BaseModel):
    status: str


@app.get("/api/health", tags=["Hệ thống"], response_model=Health)
async def alive():
    """Tiến trình còn sống. Không đi qua hàng chờ, nên máy đang bận vẫn trả lời được và không bị khởi động lại oan."""
    return Health(status="ok")


@app.get("/api/health/db", tags=["Hệ thống"], response_model=Health)
def database_health():
    with engine.connect() as connection:
        connection.execute(text("SELECT 1"))
    return Health(status="ok")


@app.exception_handler(StarletteHTTPException)
async def serve_frontend(request: Request, exc: StarletteHTTPException):
    """Đường dẫn không thuộc API thì trả về giao diện React để React Router xử lý."""
    path = request.url.path
    index = FRONTEND_DIR / "index.html"
    if exc.status_code == 404 and request.method in ("GET", "HEAD") and not path.startswith("/api") and index.is_file():
        file = static.find(FRONTEND_DIR, path)
        if file is not None:
            return static.respond(request, file)
        # Đường dẫn trang không có phần mở rộng. Thiếu ảnh hay mô hình thì phải báo 404 thật,
        # để giao diện biết mà chuyển sang nguồn dự phòng.
        if not Path(path).suffix:
            return static.respond(request, index)
    return await api.on_http_error(request, exc)
