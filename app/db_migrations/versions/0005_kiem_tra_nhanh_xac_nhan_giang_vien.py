"""Kiểm tra nhanh không cần tài khoản, vai trò gia sư và quản trị viên, yêu cầu xác nhận giảng viên.

Revision ID: 0005
Revises: 0004
Create Date: 2026-12-26 13:26:47.090137
"""

import sqlalchemy as sa
from alembic import op

revision = '0005'
down_revision = '0004'
branch_labels = None
depends_on = None


def upgrade() -> None:
    op.drop_constraint('ck_users_role', 'users', type_='check')
    op.create_check_constraint('ck_users_role', 'users', "role IN ('teacher', 'student', 'tutor', 'admin')")
    op.create_table('quick_tests',
    sa.Column('id', sa.Integer(), nullable=False),
    sa.Column('owner_id', sa.Integer(), nullable=False),
    sa.Column('code', sa.String(length=6), nullable=False),
    sa.Column('title', sa.String(length=200), nullable=False),
    sa.Column('mode', sa.String(length=10), nullable=False),
    sa.Column('duration_minutes', sa.Integer(), nullable=False),
    sa.Column('shuffle', sa.Boolean(), nullable=False),
    sa.Column('show_result', sa.String(length=10), nullable=False),
    sa.Column('roster', sa.JSON(), nullable=False),
    sa.Column('questions', sa.JSON(), nullable=False),
    sa.Column('state', sa.String(length=10), nullable=False),
    sa.Column('created_at', sa.DateTime(timezone=True), nullable=False),
    sa.Column('updated_at', sa.DateTime(timezone=True), nullable=False),
    sa.Column('started_at', sa.DateTime(timezone=True), nullable=True),
    sa.Column('ends_at', sa.DateTime(timezone=True), nullable=True),
    sa.Column('ended_at', sa.DateTime(timezone=True), nullable=True),
    sa.CheckConstraint("mode IN ('together', 'anytime')", name='ck_quick_tests_mode'),
    sa.CheckConstraint("show_result IN ('all', 'score', 'end')", name='ck_quick_tests_show'),
    sa.CheckConstraint("state IN ('draft', 'open', 'running', 'ended')", name='ck_quick_tests_state'),
    sa.CheckConstraint('duration_minutes > 0', name='ck_quick_tests_duration'),
    sa.ForeignKeyConstraint(['owner_id'], ['users.id'], ondelete='CASCADE'),
    sa.PrimaryKeyConstraint('id'),
    sa.UniqueConstraint('code')
    )
    op.create_index(op.f('ix_quick_tests_owner_id'), 'quick_tests', ['owner_id'], unique=False)
    op.create_index('ix_quick_tests_running', 'quick_tests', ['ends_at'], unique=False, postgresql_where=sa.text("state = 'running'"))
    op.create_table('teacher_requests',
    sa.Column('id', sa.Integer(), nullable=False),
    sa.Column('user_id', sa.Integer(), nullable=False),
    sa.Column('status', sa.String(length=10), nullable=False),
    sa.Column('workplace', sa.String(length=200), nullable=False),
    sa.Column('note', sa.String(length=1000), server_default='', nullable=False),
    sa.Column('created_at', sa.DateTime(timezone=True), nullable=False),
    sa.Column('decided_at', sa.DateTime(timezone=True), nullable=True),
    sa.Column('reviewer_id', sa.Integer(), nullable=True),
    sa.Column('reason', sa.String(length=500), server_default='', nullable=False),
    sa.CheckConstraint("status IN ('open', 'approved', 'rejected')", name='ck_teacher_requests_status'),
    sa.ForeignKeyConstraint(['reviewer_id'], ['users.id'], ondelete='SET NULL'),
    sa.ForeignKeyConstraint(['user_id'], ['users.id'], ondelete='CASCADE'),
    sa.PrimaryKeyConstraint('id')
    )
    op.create_index('ix_teacher_requests_status', 'teacher_requests', ['status', 'created_at'], unique=False)
    op.create_index(op.f('ix_teacher_requests_user_id'), 'teacher_requests', ['user_id'], unique=False)
    op.create_index('uq_teacher_requests_open', 'teacher_requests', ['user_id'], unique=True, postgresql_where=sa.text("status = 'open'"), sqlite_where=sa.text("status = 'open'"))
    op.create_table('quick_entries',
    sa.Column('id', sa.Integer(), nullable=False),
    sa.Column('test_id', sa.Integer(), nullable=False),
    sa.Column('name', sa.String(length=80), nullable=False),
    sa.Column('name_key', sa.String(length=80), nullable=False),
    sa.Column('token_hash', sa.String(length=64), nullable=True),
    sa.Column('joined_at', sa.DateTime(timezone=True), nullable=False),
    sa.Column('started_at', sa.DateTime(timezone=True), nullable=True),
    sa.Column('deadline_at', sa.DateTime(timezone=True), nullable=True),
    sa.Column('submitted_at', sa.DateTime(timezone=True), nullable=True),
    sa.Column('auto_submitted', sa.Boolean(), nullable=False),
    sa.Column('question_order', sa.JSON(), nullable=False),
    sa.Column('choice_order', sa.JSON(), nullable=False),
    sa.Column('answers', sa.JSON(), nullable=False),
    sa.Column('correct', sa.Integer(), nullable=True),
    sa.Column('score', sa.Numeric(precision=4, scale=2), nullable=True),
    sa.Column('leaves', sa.Integer(), server_default='0', nullable=False),
    sa.CheckConstraint('score >= 0 AND score <= 10', name='ck_quick_entries_score'),
    sa.ForeignKeyConstraint(['test_id'], ['quick_tests.id'], ondelete='CASCADE'),
    sa.PrimaryKeyConstraint('id'),
    sa.UniqueConstraint('test_id', 'name_key', name='uq_quick_entries_name'),
    sa.UniqueConstraint('token_hash')
    )
    op.create_index('ix_quick_entries_open', 'quick_entries', ['deadline_at'], unique=False, postgresql_where=sa.text('submitted_at IS NULL'))
    op.create_index(op.f('ix_quick_entries_test_id'), 'quick_entries', ['test_id'], unique=False)
    op.create_table('teacher_proofs',
    sa.Column('id', sa.Integer(), nullable=False),
    sa.Column('request_id', sa.Integer(), nullable=False),
    sa.Column('filename', sa.String(length=255), nullable=False),
    sa.Column('media_type', sa.String(length=30), nullable=False),
    sa.Column('size', sa.Integer(), nullable=False),
    sa.Column('content', sa.LargeBinary(), nullable=False),
    sa.ForeignKeyConstraint(['request_id'], ['teacher_requests.id'], ondelete='CASCADE'),
    sa.PrimaryKeyConstraint('id')
    )
    op.create_index(op.f('ix_teacher_proofs_request_id'), 'teacher_proofs', ['request_id'], unique=False)


def downgrade() -> None:
    op.drop_index(op.f('ix_teacher_proofs_request_id'), table_name='teacher_proofs')
    op.drop_table('teacher_proofs')
    op.drop_index(op.f('ix_quick_entries_test_id'), table_name='quick_entries')
    op.drop_index('ix_quick_entries_open', table_name='quick_entries', postgresql_where=sa.text('submitted_at IS NULL'))
    op.drop_table('quick_entries')
    op.drop_index('uq_teacher_requests_open', table_name='teacher_requests', postgresql_where=sa.text("status = 'open'"), sqlite_where=sa.text("status = 'open'"))
    op.drop_index(op.f('ix_teacher_requests_user_id'), table_name='teacher_requests')
    op.drop_index('ix_teacher_requests_status', table_name='teacher_requests')
    op.drop_table('teacher_requests')
    op.drop_index('ix_quick_tests_running', table_name='quick_tests', postgresql_where=sa.text("state = 'running'"))
    op.drop_index(op.f('ix_quick_tests_owner_id'), table_name='quick_tests')
    op.drop_table('quick_tests')
    op.execute("UPDATE users SET role = 'student' WHERE role IN ('tutor', 'admin')")
    op.drop_constraint('ck_users_role', 'users', type_='check')
    op.create_check_constraint('ck_users_role', 'users', "role IN ('teacher', 'student')")
