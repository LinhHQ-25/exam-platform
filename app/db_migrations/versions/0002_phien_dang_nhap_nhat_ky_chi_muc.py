"""Phiên đăng nhập trên máy chủ, nhật ký thao tác, mã số sinh viên, chỉ mục và ràng buộc.

Revision ID: 0002
Revises: 0001
Create Date: 2026-12-26 05:02:29.904869
"""

import sqlalchemy as sa
from alembic import op

revision = '0002'
down_revision = '0001'
branch_labels = None
depends_on = None


def upgrade() -> None:
    op.create_table('audit_logs',
    sa.Column('id', sa.Integer(), nullable=False),
    sa.Column('at', sa.DateTime(timezone=True), nullable=False),
    sa.Column('actor_id', sa.Integer(), nullable=True),
    sa.Column('action', sa.String(length=40), nullable=False),
    sa.Column('entity', sa.String(length=20), server_default='', nullable=False),
    sa.Column('entity_id', sa.Integer(), nullable=True),
    sa.Column('detail', sa.JSON(), nullable=False),
    sa.Column('ip', sa.String(length=45), server_default='', nullable=False),
    sa.ForeignKeyConstraint(['actor_id'], ['users.id'], ondelete='SET NULL'),
    sa.PrimaryKeyConstraint('id')
    )
    op.create_index(op.f('ix_audit_logs_actor_id'), 'audit_logs', ['actor_id'], unique=False)
    op.create_index(op.f('ix_audit_logs_at'), 'audit_logs', ['at'], unique=False)
    op.create_index('ix_audit_logs_entity', 'audit_logs', ['entity', 'entity_id', 'at'], unique=False)
    op.create_table('user_sessions',
    sa.Column('id', sa.Integer(), nullable=False),
    sa.Column('user_id', sa.Integer(), nullable=False),
    sa.Column('token_hash', sa.String(length=64), nullable=False),
    sa.Column('created_at', sa.DateTime(timezone=True), nullable=False),
    sa.Column('last_seen_at', sa.DateTime(timezone=True), nullable=False),
    sa.Column('expires_at', sa.DateTime(timezone=True), nullable=False),
    sa.Column('user_agent', sa.String(length=255), server_default='', nullable=False),
    sa.Column('ip', sa.String(length=45), server_default='', nullable=False),
    sa.ForeignKeyConstraint(['user_id'], ['users.id'], ondelete='CASCADE'),
    sa.PrimaryKeyConstraint('id'),
    sa.UniqueConstraint('token_hash')
    )
    op.create_index(op.f('ix_user_sessions_expires_at'), 'user_sessions', ['expires_at'], unique=False)
    op.create_index(op.f('ix_user_sessions_user_id'), 'user_sessions', ['user_id'], unique=False)
    op.create_index('ix_answers_question_id', 'answers', ['question_id'], unique=False)
    op.create_index('ix_answers_queue', 'answers', ['grade_status', 'saved_at'], unique=False, postgresql_where=sa.text("grade_status IN ('waiting_ai', 'needs_review')"))
    op.create_index('ix_appeals_question_id', 'appeals', ['question_id'], unique=False)
    op.add_column('attempts', sa.Column('session_id', sa.Integer(), nullable=True))
    op.create_index('ix_attempts_open', 'attempts', ['deadline_at'], unique=False, postgresql_where=sa.text('submitted_at IS NULL'))
    op.create_foreign_key('attempts_session_id_fkey', 'attempts', 'user_sessions', ['session_id'], ['id'], ondelete='SET NULL')
    op.create_index('ix_class_members_student_id', 'class_members', ['student_id'], unique=False)
    op.create_index('ix_exam_questions_question_id', 'exam_questions', ['question_id'], unique=False)
    op.create_index('ix_questions_bank', 'questions', ['course_id', 'archived', 'chapter'], unique=False)
    op.add_column('users', sa.Column('student_code', sa.String(length=20), server_default='', nullable=False))
    op.create_check_constraint('ck_exam_questions_points', 'exam_questions', 'points > 0')
    op.create_check_constraint('ck_assignments_window', 'assignments', 'closes_at > opens_at')
    op.create_check_constraint('ck_assignments_duration', 'assignments', 'duration_minutes > 0')
    op.create_check_constraint('ck_answers_points', 'answers', 'points >= 0')


def downgrade() -> None:
    op.drop_constraint('ck_answers_points', 'answers', type_='check')
    op.drop_constraint('ck_assignments_duration', 'assignments', type_='check')
    op.drop_constraint('ck_assignments_window', 'assignments', type_='check')
    op.drop_constraint('ck_exam_questions_points', 'exam_questions', type_='check')
    op.drop_column('users', 'student_code')
    op.drop_index('ix_questions_bank', table_name='questions')
    op.drop_index('ix_exam_questions_question_id', table_name='exam_questions')
    op.drop_index('ix_class_members_student_id', table_name='class_members')
    op.drop_constraint('attempts_session_id_fkey', 'attempts', type_='foreignkey')
    op.drop_index('ix_attempts_open', table_name='attempts', postgresql_where=sa.text('submitted_at IS NULL'))
    op.drop_column('attempts', 'session_id')
    op.drop_index('ix_appeals_question_id', table_name='appeals')
    op.drop_index('ix_answers_queue', table_name='answers', postgresql_where=sa.text("grade_status IN ('waiting_ai', 'needs_review')"))
    op.drop_index('ix_answers_question_id', table_name='answers')
    op.drop_index(op.f('ix_user_sessions_user_id'), table_name='user_sessions')
    op.drop_index(op.f('ix_user_sessions_expires_at'), table_name='user_sessions')
    op.drop_table('user_sessions')
    op.drop_index('ix_audit_logs_entity', table_name='audit_logs')
    op.drop_index(op.f('ix_audit_logs_at'), table_name='audit_logs')
    op.drop_index(op.f('ix_audit_logs_actor_id'), table_name='audit_logs')
    op.drop_table('audit_logs')
