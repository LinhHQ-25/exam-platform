"""Kết luận của giảng viên khi đối chiếu bài làm; tuỳ chọn cho dùng tài liệu giấy.

Revision ID: 0003
Revises: 0002
Create Date: 2026-12-26 05:40:26.762040
"""

import sqlalchemy as sa
from alembic import op

revision = '0003'
down_revision = '0002'
branch_labels = None
depends_on = None


def upgrade() -> None:
    op.create_table('integrity_reviews',
    sa.Column('id', sa.Integer(), nullable=False),
    sa.Column('assignment_id', sa.Integer(), nullable=False),
    sa.Column('first_id', sa.Integer(), nullable=False),
    sa.Column('second_id', sa.Integer(), nullable=True),
    sa.Column('verdict', sa.String(length=10), nullable=False),
    sa.Column('note', sa.Text(), server_default='', nullable=False),
    sa.Column('reviewer_id', sa.Integer(), nullable=True),
    sa.Column('at', sa.DateTime(timezone=True), nullable=False),
    sa.CheckConstraint("verdict IN ('cleared', 'confirmed')", name='ck_integrity_verdict'),
    sa.CheckConstraint('second_id IS NULL OR first_id < second_id', name='ck_integrity_order'),
    sa.ForeignKeyConstraint(['assignment_id'], ['assignments.id'], ondelete='CASCADE'),
    sa.ForeignKeyConstraint(['first_id'], ['attempts.id'], ondelete='CASCADE'),
    sa.ForeignKeyConstraint(['reviewer_id'], ['users.id'], ondelete='SET NULL'),
    sa.ForeignKeyConstraint(['second_id'], ['attempts.id'], ondelete='CASCADE'),
    sa.PrimaryKeyConstraint('id')
    )
    op.create_index(op.f('ix_integrity_reviews_assignment_id'), 'integrity_reviews', ['assignment_id'], unique=False)
    op.create_index('ix_integrity_reviews_pair', 'integrity_reviews', ['first_id', 'second_id'], unique=False)
    op.create_index(op.f('ix_integrity_reviews_second_id'), 'integrity_reviews', ['second_id'], unique=False)
    op.add_column('assignments', sa.Column('open_book', sa.Boolean(), server_default='false', nullable=False))


def downgrade() -> None:
    op.drop_column('assignments', 'open_book')
    op.drop_index(op.f('ix_integrity_reviews_second_id'), table_name='integrity_reviews')
    op.drop_index('ix_integrity_reviews_pair', table_name='integrity_reviews')
    op.drop_index(op.f('ix_integrity_reviews_assignment_id'), table_name='integrity_reviews')
    op.drop_table('integrity_reviews')
