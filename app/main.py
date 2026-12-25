from contextlib import asynccontextmanager
from pathlib import Path

from fastapi import FastAPI, Request
from fastapi.exception_handlers import http_exception_handler
from fastapi.responses import FileResponse
from fastapi.staticfiles import StaticFiles
from sqlalchemy import text
from starlette.exceptions import HTTPException as StarletteHTTPException

from app import models  # noqa: F401  (đăng ký các bảng với Base)
from app import migrations
from app.database import Base, engine
from app.routers import auth, classes

FRONTEND_DIR = Path(__file__).resolve().parent.parent / "frontend" / "dist"


@asynccontextmanager
async def lifespan(app: FastAPI):
    Base.metadata.create_all(engine)
    migrations.upgrade(engine)
    yield


app = FastAPI(title="Exam Platform", lifespan=lifespan, docs_url="/api/docs", openapi_url="/api/openapi.json")
app.include_router(auth.router, prefix="/api")
app.include_router(classes.router, prefix="/api")


@app.get("/api/health/db", tags=["Hệ thống"])
def database_health():
    with engine.connect() as connection:
        connection.execute(text("SELECT 1"))
    return {"database": "ok"}


if (FRONTEND_DIR / "assets").is_dir():
    app.mount("/assets", StaticFiles(directory=FRONTEND_DIR / "assets"), name="assets")


@app.exception_handler(StarletteHTTPException)
async def serve_frontend(request: Request, exc: StarletteHTTPException):
    """Đường dẫn không thuộc API thì trả về giao diện React để React Router xử lý."""
    path = request.url.path
    index = FRONTEND_DIR / "index.html"
    if exc.status_code == 404 and request.method == "GET" and not path.startswith("/api") and index.is_file():
        file = (FRONTEND_DIR / path.lstrip("/")).resolve()
        if file.is_file() and FRONTEND_DIR in file.parents:
            return FileResponse(file)
        return FileResponse(index)
    return await http_exception_handler(request, exc)
