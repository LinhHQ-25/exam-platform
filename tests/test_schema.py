"""Migration phải khớp với models, kể cả khi đi từ database đời đầu. Chỉ chạy trên PostgreSQL."""

import os

import pytest
from alembic.autogenerate import compare_metadata
from alembic.migration import MigrationContext
from sqlalchemy import create_engine, inspect, text

from app import migrations
from app.database import Base

pytestmark = pytest.mark.postgres

FIRST_SCHEMA = """
CREATE TABLE users (id SERIAL PRIMARY KEY, full_name VARCHAR(100) NOT NULL, email VARCHAR(255) NOT NULL UNIQUE,
  password_hash VARCHAR(255) NOT NULL, role VARCHAR(10) NOT NULL, created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  CONSTRAINT ck_users_role CHECK (role IN ('teacher', 'student')));
CREATE TABLE classes (id SERIAL PRIMARY KEY, name VARCHAR(100) NOT NULL, code VARCHAR(10) NOT NULL UNIQUE,
  teacher_id INTEGER NOT NULL REFERENCES users(id), subject_id VARCHAR(30) NOT NULL DEFAULT 'toan',
  grade INTEGER NOT NULL DEFAULT 12, school_year VARCHAR(9) NOT NULL DEFAULT '2026-2027',
  created_at TIMESTAMPTZ NOT NULL DEFAULT now());
CREATE INDEX ix_classes_teacher_id ON classes (teacher_id);
CREATE TABLE class_members (class_id INTEGER NOT NULL REFERENCES classes(id) ON DELETE CASCADE,
  student_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE, joined_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  PRIMARY KEY (class_id, student_id));
CREATE TABLE questions (id SERIAL PRIMARY KEY, subject VARCHAR(100), content TEXT);
INSERT INTO users (full_name, email, password_hash, role) VALUES ('Người Cũ', 'cu@example.com', 'x', 'teacher');
INSERT INTO classes (name, code, teacher_id) VALUES ('Lớp cũ', 'ABCDEF', 1);
"""


@pytest.fixture
def empty_engine():
    engine = create_engine(os.environ["TEST_DATABASE_URL"])
    with engine.begin() as connection:
        connection.execute(text("DROP SCHEMA public CASCADE"))
        connection.execute(text("CREATE SCHEMA public"))
    yield engine
    with engine.begin() as connection:
        connection.execute(text("DROP SCHEMA public CASCADE"))
        connection.execute(text("CREATE SCHEMA public"))
    engine.dispose()


def differences(engine):
    with engine.connect() as connection:
        return compare_metadata(MigrationContext.configure(connection), Base.metadata)


def check_names(engine):
    inspector = inspect(engine)
    return {(t, c["name"]) for t in inspector.get_table_names() for c in inspector.get_check_constraints(t)}


def test_migrations_build_the_same_schema_as_models(empty_engine):
    migrations.upgrade(empty_engine)
    assert differences(empty_engine) == []
    built = check_names(empty_engine)
    expected = {
        (table.name, constraint.name)
        for table in Base.metadata.tables.values()
        for constraint in table.constraints
        if constraint.__class__.__name__ == "CheckConstraint"
    }
    assert built == expected


def test_first_version_database_is_adopted_without_losing_data(empty_engine):
    with empty_engine.begin() as connection:
        connection.execute(text(FIRST_SCHEMA))
    migrations.upgrade(empty_engine)
    migrations.upgrade(empty_engine)  # khởi động lại lần nữa vẫn an toàn
    assert differences(empty_engine) == []
    with empty_engine.connect() as connection:
        assert connection.execute(text("SELECT name, term FROM classes")).one() == ("Lớp cũ", 1)
