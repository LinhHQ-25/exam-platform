"""Thay đổi cấu trúc cho database đã tạo từ trước.

create_all chỉ tạo bảng mới, không thêm cột vào bảng đã có, nên các cột
bổ sung sau được thêm ở đây. Mỗi câu lệnh chạy lại nhiều lần vẫn an toàn.
"""

from sqlalchemy import Engine, text

POSTGRES_STEPS = [
    "ALTER TABLE classes ADD COLUMN IF NOT EXISTS subject_id VARCHAR(30) NOT NULL DEFAULT 'toan'",
    "ALTER TABLE classes ADD COLUMN IF NOT EXISTS grade INTEGER NOT NULL DEFAULT 12",
    "ALTER TABLE classes ADD COLUMN IF NOT EXISTS school_year VARCHAR(9) NOT NULL DEFAULT '2026-2027'",
    "ALTER TABLE classes ADD COLUMN IF NOT EXISTS created_at TIMESTAMPTZ NOT NULL DEFAULT now()",
    "ALTER TABLE class_members ADD COLUMN IF NOT EXISTS joined_at TIMESTAMPTZ NOT NULL DEFAULT now()",
]


def upgrade(engine: Engine) -> None:
    if engine.dialect.name != "postgresql":
        return
    with engine.begin() as connection:
        for step in POSTGRES_STEPS:
            connection.execute(text(step))
