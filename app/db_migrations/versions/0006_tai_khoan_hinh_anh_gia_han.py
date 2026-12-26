"""Xác nhận email, xác thực hai lớp, hình trong câu hỏi, lưu trữ lớp, gia hạn riêng và thời hạn phúc khảo.

Revision ID: 0006
Revises: 0005
"""

import sqlalchemy as sa
from alembic import op

revision = "0006"
down_revision = "0005"
branch_labels = None
depends_on = None

MOMENT = sa.DateTime(timezone=True)


def upgrade() -> None:
    op.add_column("users", sa.Column("email_verified_at", MOMENT, nullable=True))
    op.add_column("users", sa.Column("must_verify", sa.Boolean(), nullable=False, server_default="false"))
    op.create_table(
        "email_codes",
        sa.Column("id", sa.Integer(), primary_key=True),
        sa.Column("user_id", sa.Integer(), sa.ForeignKey("users.id", ondelete="CASCADE"), nullable=False),
        sa.Column("purpose", sa.String(10), nullable=False),
        sa.Column("email", sa.String(255), nullable=False),
        sa.Column("code_hash", sa.String(64), nullable=False),
        sa.Column("tries", sa.Integer(), nullable=False, server_default="0"),
        sa.Column("expires_at", MOMENT, nullable=False),
        sa.CheckConstraint("purpose IN ('verify', 'change', 'reset')", name="ck_email_codes_purpose"),
        sa.UniqueConstraint("user_id", "purpose", name="uq_email_codes_user_purpose"),
    )
    op.create_index("ix_email_codes_expires_at", "email_codes", ["expires_at"])
    op.create_table(
        "second_factors",
        sa.Column("user_id", sa.Integer(), sa.ForeignKey("users.id", ondelete="CASCADE"), primary_key=True),
        sa.Column("salt", sa.String(64), nullable=False),
        sa.Column("confirmed_at", MOMENT, nullable=True),
        sa.Column("last_step", sa.Integer(), nullable=False, server_default="0"),
        sa.Column("recovery", sa.JSON(), nullable=False),
    )
    op.create_table(
        "pictures",
        sa.Column("id", sa.String(32), primary_key=True),
        sa.Column("owner_id", sa.Integer(), sa.ForeignKey("users.id", ondelete="CASCADE"), nullable=False),
        sa.Column("media_type", sa.String(20), nullable=False),
        sa.Column("width", sa.Integer(), nullable=False),
        sa.Column("height", sa.Integer(), nullable=False),
        sa.Column("size", sa.Integer(), nullable=False),
        sa.Column("digest", sa.String(64), nullable=False),
        sa.Column("created_at", MOMENT, nullable=False),
        sa.Column("content", sa.LargeBinary(), nullable=False),
    )
    op.create_index("ix_pictures_owner", "pictures", ["owner_id", "digest"])
    op.create_index("ix_pictures_created_at", "pictures", ["created_at"])
    op.add_column("classes", sa.Column("archived_at", MOMENT, nullable=True))
    op.add_column("questions", sa.Column("images", sa.JSON(), nullable=False, server_default="[]"))
    op.add_column("assignments", sa.Column("appeal_days", sa.Integer(), nullable=False, server_default="7"))
    op.create_check_constraint("ck_assignments_appeal_days", "assignments", "appeal_days >= 0")
    op.add_column("attempts", sa.Column("extra_minutes", sa.Integer(), nullable=False, server_default="0"))
    op.add_column("attempts", sa.Column("scored_at", MOMENT, nullable=True))
    # Bài cũ không ghi lại lúc chấm xong, nên coi như có điểm ngay khi nộp.
    op.execute(
        """
        UPDATE attempts SET scored_at = submitted_at
        WHERE submitted_at IS NOT NULL AND NOT EXISTS (
            SELECT 1 FROM answers
            WHERE answers.attempt_id = attempts.id AND answers.grade_status IN ('waiting_ai', 'needs_review')
        )
        """
    )
    # Câu hỏi trong các bài kiểm tra nhanh nằm trong một ô JSON; thêm trường hình trống cho khớp với mã mới.
    op.execute(
        """
        UPDATE quick_tests SET questions = (
            SELECT json_agg((item::jsonb || '{"images": []}'::jsonb)::json ORDER BY position)
            FROM json_array_elements(quick_tests.questions) WITH ORDINALITY AS list(item, position)
        )
        WHERE json_array_length(questions) > 0
        """
    )


def downgrade() -> None:
    op.drop_column("attempts", "scored_at")
    op.drop_column("attempts", "extra_minutes")
    op.drop_constraint("ck_assignments_appeal_days", "assignments", type_="check")
    op.drop_column("assignments", "appeal_days")
    op.drop_column("questions", "images")
    op.drop_column("classes", "archived_at")
    op.drop_table("pictures")
    op.drop_table("second_factors")
    op.drop_table("email_codes")
    op.drop_column("users", "must_verify")
    op.drop_column("users", "email_verified_at")
