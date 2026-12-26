from alembic import context

from app import models  # noqa: F401  (đăng ký các bảng với Base)
from app.database import Base, engine


def render_item(type_, obj, autogen_context):
    """Kiểu DateTime riêng của dự án được ghi thành sa.DateTime trong tệp migration."""
    if type_ == "type" and isinstance(obj, models.DateTime):
        return "sa.DateTime(timezone=True)"
    return False


def run(connection) -> None:
    context.configure(connection=connection, target_metadata=Base.metadata, render_item=render_item)
    with context.begin_transaction():
        context.run_migrations()


# Ứng dụng truyền sẵn kết nối khi khởi động; chạy từ dòng lệnh thì tự mở.
connection = context.config.attributes.get("connection")
if connection is not None:
    run(connection)
else:
    with engine.connect() as opened:
        run(opened)
