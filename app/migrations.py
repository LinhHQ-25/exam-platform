"""Đưa database lên cấu trúc mới nhất khi ứng dụng khởi động.

PostgreSQL dùng Alembic (app/db_migrations). SQLite chỉ dùng cho kiểm thử nên tạo bảng trực tiếp.
"""

from pathlib import Path

from alembic import command
from alembic.config import Config
from sqlalchemy import Connection, Engine, inspect, text

from app.database import Base

SCRIPTS = Path(__file__).resolve().parent / "db_migrations"
LOCK_KEY = 7_202_612  # số bất kỳ, chỉ cần giống nhau giữa các tiến trình

# Database tạo trước khi có Alembic: các bảng thi cũ chưa từng có API ghi dữ liệu nên được tạo lại,
# bảng lớp được thêm cột cho khớp với bản nền tảng 0001.
OLD_EXAM_TABLES = ["answers", "attempts", "exam_questions", "exams", "choices", "questions"]
LEGACY_STEPS = [
    "ALTER TABLE classes ADD COLUMN IF NOT EXISTS course_id INTEGER REFERENCES courses(id) ON DELETE SET NULL",
    "ALTER TABLE classes ADD COLUMN IF NOT EXISTS term INTEGER NOT NULL DEFAULT 1",
    "ALTER TABLE classes ADD COLUMN IF NOT EXISTS school_year VARCHAR(9) NOT NULL DEFAULT '2026-2027'",
    "ALTER TABLE classes ADD COLUMN IF NOT EXISTS created_at TIMESTAMPTZ NOT NULL DEFAULT now()",
    "ALTER TABLE classes DROP COLUMN IF EXISTS subject_id",
    "ALTER TABLE classes DROP COLUMN IF EXISTS grade",
    "ALTER TABLE class_members ADD COLUMN IF NOT EXISTS joined_at TIMESTAMPTZ NOT NULL DEFAULT now()",
]


def alembic_config(connection: Connection) -> Config:
    config = Config()
    config.set_main_option("script_location", str(SCRIPTS))
    config.attributes["connection"] = connection
    return config


def adopt_legacy(connection: Connection) -> None:
    inspector = inspect(connection)
    tables = set(inspector.get_table_names())
    if "alembic_version" in tables or "classes" not in tables:
        return
    if "questions" in tables and "kind" not in {column["name"] for column in inspector.get_columns("questions")}:
        connection.execute(text(f"DROP TABLE IF EXISTS {', '.join(OLD_EXAM_TABLES)} CASCADE"))
    Base.metadata.tables["courses"].create(connection, checkfirst=True)
    for step in LEGACY_STEPS:
        connection.execute(text(step))


def upgrade(engine: Engine) -> None:
    if engine.dialect.name != "postgresql":
        Base.metadata.create_all(engine)
        return
    # Mọi thay đổi nằm trong một giao dịch: lỗi giữa chừng thì database trở về như cũ.
    with engine.begin() as connection:
        connection.execute(text("SELECT pg_advisory_xact_lock(:key)"), {"key": LOCK_KEY})
        adopt_legacy(connection)
        command.upgrade(alembic_config(connection), "head")
