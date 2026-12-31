"""Kho ôn tập của học phần và ảnh chụp bài viết tay cho câu tự luận.

Revision ID: 0007
Revises: 0006
"""

import sqlalchemy as sa
from alembic import op

revision = "0007"
down_revision = "0006"
branch_labels = None
depends_on = None

MOMENT = sa.DateTime(timezone=True)


def upgrade() -> None:
    op.add_column("questions", sa.Column("practice", sa.Boolean(), nullable=False, server_default="false"))
    op.create_table(
        "practice_records",
        sa.Column("student_id", sa.Integer(), sa.ForeignKey("users.id", ondelete="CASCADE"), primary_key=True),
        sa.Column("question_id", sa.Integer(), sa.ForeignKey("questions.id", ondelete="CASCADE"), primary_key=True),
        sa.Column("seen", sa.Integer(), nullable=False),
        sa.Column("right", sa.Integer(), nullable=False),
        sa.Column("first_right", sa.Boolean(), nullable=False),
        sa.Column("last_right", sa.Boolean(), nullable=False),
        sa.Column("last_at", MOMENT, nullable=False),
    )
    op.create_index("ix_practice_records_question_id", "practice_records", ["question_id"])
    op.add_column("assignments", sa.Column("allow_photos", sa.Boolean(), nullable=False, server_default="false"))
    op.add_column("answers", sa.Column("photo_count", sa.Integer(), nullable=False, server_default="0"))
    op.add_column("answers", sa.Column("transcript", sa.Text(), nullable=False, server_default=""))
    op.create_table(
        "answer_photos",
        sa.Column("id", sa.String(32), primary_key=True),
        sa.Column("attempt_id", sa.Integer(), sa.ForeignKey("attempts.id", ondelete="CASCADE"), nullable=False),
        sa.Column("question_id", sa.Integer(), sa.ForeignKey("questions.id"), nullable=False),
        sa.Column("position", sa.Integer(), nullable=False),
        sa.Column("media_type", sa.String(20), nullable=False),
        sa.Column("width", sa.Integer(), nullable=False),
        sa.Column("height", sa.Integer(), nullable=False),
        sa.Column("size", sa.Integer(), nullable=False),
        sa.Column("created_at", MOMENT, nullable=False),
        sa.Column("content", sa.LargeBinary(), nullable=False),
    )
    op.create_index("ix_answer_photos_answer", "answer_photos", ["attempt_id", "question_id", "position"])


def downgrade() -> None:
    op.drop_table("answer_photos")
    op.drop_column("answers", "transcript")
    op.drop_column("answers", "photo_count")
    op.drop_column("assignments", "allow_photos")
    op.drop_table("practice_records")
    op.drop_column("questions", "practice")
