import os

from dotenv import load_dotenv
from sqlalchemy import URL, create_engine, event
from sqlalchemy.orm import DeclarativeBase, sessionmaker

load_dotenv()


def database_url() -> URL | str:
    """Ưu tiên DATABASE_URL (khi deploy), nếu không thì dùng PostgreSQL trong Docker trên máy."""
    url = os.environ.get("DATABASE_URL", "").strip()
    if url:
        if url.startswith("postgres://"):
            url = "postgresql+psycopg://" + url[len("postgres://") :]
        elif url.startswith("postgresql://"):
            url = "postgresql+psycopg://" + url[len("postgresql://") :]
        return url
    return URL.create(
        "postgresql+psycopg",
        username="exam",
        password=os.environ["DB_PASSWORD"],
        host=os.environ.get("DB_HOST", "127.0.0.1"),
        port=int(os.environ.get("DB_PORT", "5433")),
        database="exam_platform",
    )


DATABASE_URL = database_url()


# Số tiến trình web (uvicorn đọc cùng biến này). Tổng kết nối của mọi tiến trình phải nằm trong
# max_connections của PostgreSQL (mặc định 100), nên mỗi tiến trình chỉ được một phần.
PROCESSES = max(1, int(os.environ.get("WEB_CONCURRENCY", "1")))
CONNECTIONS = max(8, min(30, int(os.environ.get("DB_CONNECTIONS", "80")) // PROCESSES))
POOL_SIZE = max(4, CONNECTIONS // 3)
POOL_OVERFLOW = CONNECTIONS - POOL_SIZE
# Số yêu cầu API được xử lý cùng lúc, chừa vài kết nối cho việc nền và WebSocket. Không giới hạn thì khi cả
# trăm sinh viên bấm cùng lúc, các yêu cầu đang giữ kết nối lại chờ luồng, còn các luồng thì chờ kết nối: kẹt cứng.
MAX_REQUESTS = CONNECTIONS - min(5, CONNECTIONS // 4)


def enforce_links(engine):
    """SQLite mặc định bỏ qua khoá ngoại; bật lên để xoá dữ liệu cho cùng kết quả với PostgreSQL."""

    @event.listens_for(engine, "connect")
    def on_connect(connection, _):
        connection.execute("PRAGMA foreign_keys=ON")

    return engine


def make_engine(url: URL | str):
    if str(url).startswith("sqlite"):
        return enforce_links(create_engine(url))
    return create_engine(
        url,
        pool_pre_ping=True,
        pool_size=POOL_SIZE,
        max_overflow=POOL_OVERFLOW,
        pool_timeout=10,
        # Truy vấn chạy quá lâu hoặc giao dịch bị bỏ quên tự huỷ, không giữ khoá của người khác.
        connect_args={"options": "-c statement_timeout=15000 -c lock_timeout=8000 -c idle_in_transaction_session_timeout=60000"},
    )


engine = make_engine(DATABASE_URL)
SessionLocal = sessionmaker(bind=engine)


class Base(DeclarativeBase):
    pass


def get_db():
    with SessionLocal() as db:
        yield db
