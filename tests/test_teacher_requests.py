"""Người chưa có mã giảng viên gửi minh chứng, quản trị viên duyệt."""

from datetime import timedelta

import pytest
from sqlalchemy import func, select

from app.account import make_admin
from app.models import AuditLog, PasswordReset, TeacherProof, TeacherRequest, User
from app.routers.teacher_requests import purge_proofs
from app.security import hash_password
from app.timeutil import now

PNG = b"\x89PNG\r\n\x1a\n" + b"0" * 200
PDF = b"%PDF-1.7\n" + b"0" * 200
URL = "/api/teacher-requests"


@pytest.fixture
def admin(client):
    with client.session_factory() as db:
        db.add(User(full_name="Quản Trị", email="qt@example.com", password_hash=hash_password("matkhau-thu-123"), role="admin"))
        db.commit()
    token = client.post("/api/auth/login", data={"username": "qt@example.com", "password": "matkhau-thu-123"}).json()["access_token"]
    client.cookies.clear()
    return {"Authorization": f"Bearer {token}"}


@pytest.fixture
def tutor(make_user):
    return make_user("co-lan@example.com", "tutor", "Lê Thị Lan")


def send(client, who, files=None, workplace="Khoa Toán, Trường ĐH Sư phạm", note="Thẻ giảng viên"):
    files = files or [("files", ("the giảng viên.png", PNG, "image/png"))]
    return client.post(URL, data={"workplace": workplace, "note": note}, files=files, headers=who)


def test_nobody_can_register_as_admin(client):
    body = {"full_name": "Kẻ Gian", "email": "gian@example.com", "password": "matkhau-thu-123", "role": "admin"}
    assert client.post("/api/auth/register", json=body).status_code == 422


def test_tutor_cannot_use_course_features(client, tutor):
    assert client.get("/api/courses", headers=tutor).status_code == 403
    assert client.post("/api/classes", json={"name": "A", "term": 1, "school_year": "2026-2027"}, headers=tutor).status_code == 403
    assert client.get("/api/classes", headers=tutor).json()["total"] == 0


def test_approval_turns_tutor_into_teacher(client, tutor, admin):
    assert client.get(f"{URL}/mine", headers=tutor).json() == {"request": None}
    sent = send(client, tutor, [("files", ("the.png", PNG, "image/png")), ("files", ("quyet-dinh.pdf", PDF, "application/pdf"))])
    assert sent.status_code == 201, sent.text
    assert [proof["media_type"] for proof in sent.json()["proofs"]] == ["image/png", "application/pdf"]
    assert send(client, tutor).status_code == 409  # đang chờ thì không gửi thêm

    row = client.get(f"{URL}?status=open", headers=admin).json()["items"][0]
    assert (row["full_name"], row["email"], row["earlier"]) == ("Lê Thị Lan", "co-lan@example.com", 0)
    assert client.get("/api/notices", headers=admin).json()["items"][0]["to"] == "/duyet-giang-vien"

    proof = client.get(f"{URL}/{row['id']}/proofs/{row['proofs'][0]['id']}", headers=admin)
    assert proof.content == PNG and proof.headers["content-type"] == "image/png"
    assert proof.headers["content-disposition"].startswith("attachment")
    assert "sandbox" in proof.headers["content-security-policy"]

    assert client.post(f"{URL}/{row['id']}/approve", headers=admin).status_code == 204
    assert client.get("/api/auth/me", headers=tutor).json()["role"] == "teacher"
    assert client.get("/api/courses", headers=tutor).status_code == 200
    assert client.post(f"{URL}/{row['id']}/approve", headers=admin).status_code == 409
    assert "xác nhận là giảng viên" in client.get("/api/notices", headers=tutor).json()["items"][0]["title"]
    with client.session_factory() as db:
        actions = set(db.scalars(select(AuditLog.action)))
    assert {"teacher_requested", "proof_viewed", "teacher_approved"} <= actions


def test_rejection_gives_reason_and_allows_resending(client, tutor, admin):
    request = send(client, tutor).json()["id"]
    assert client.post(f"{URL}/{request}/reject", json={"reason": "Mờ"}, headers=admin).status_code == 422
    assert client.post(f"{URL}/{request}/reject", json={"reason": "Ảnh mờ, không đọc được tên."}, headers=admin).status_code == 204
    mine = client.get(f"{URL}/mine", headers=tutor).json()["request"]
    assert (mine["status"], mine["reason"]) == ("rejected", "Ảnh mờ, không đọc được tên.")
    assert client.get("/api/auth/me", headers=tutor).json()["role"] == "tutor"
    assert send(client, tutor).status_code == 201
    assert client.get(f"{URL}?status=open", headers=admin).json()["items"][0]["earlier"] == 1


def test_only_admin_sees_proofs(client, tutor, make_user):
    sent = send(client, tutor).json()
    path = f"{URL}/{sent['id']}/proofs/{sent['proofs'][0]['id']}"
    for who in (tutor, make_user("sv@example.com"), make_user("gv@example.com", "teacher")):
        assert client.get(path, headers=who).status_code == 403
        assert client.get(URL, headers=who).status_code == 403
        assert client.post(f"{URL}/{sent['id']}/approve", headers=who).status_code == 403


@pytest.mark.parametrize("raw", [b"<html><script>alert(1)</script>", b"MZ\x90\x00", b"GIF89a", b""])
def test_disguised_files_are_refused(client, tutor, raw):
    answer = send(client, tutor, [("files", ("the.png", raw, "image/png"))])
    assert answer.status_code == 422 and answer.json()["errors"][0]["field"] == "files"


def test_limits_on_files(client, tutor):
    assert send(client, tutor, [("files", (f"{n}.png", PNG, "image/png")) for n in range(4)]).status_code == 422
    assert send(client, tutor, [("files", ("to.png", PNG + b"0" * (5 * 1024 * 1024), "image/png"))]).status_code == 413
    assert send(client, tutor, workplace="  ab ").status_code == 422


def test_old_proofs_are_deleted_but_decision_stays(client, tutor, admin):
    request = send(client, tutor).json()["id"]
    client.post(f"{URL}/{request}/approve", headers=admin)
    with client.session_factory() as db:
        purge_proofs(db)
        assert db.scalar(select(func.count()).select_from(TeacherProof)) == 1
        db.get(TeacherRequest, request).decided_at = now() - timedelta(days=31)
        db.commit()
        purge_proofs(db)
        assert db.scalar(select(func.count()).select_from(TeacherProof)) == 0
    assert client.get(URL, headers=admin).json()["items"][0]["status"] == "approved"


def test_make_admin_from_command_line(client, make_user):
    make_user("gv@example.com", "teacher")
    with client.session_factory() as db:
        assert "email khác" in make_admin(db, "gv@example.com", "Quản Trị")
        assert "định dạng" in make_admin(db, "sai", "Quản Trị")
        message = make_admin(db, " QT2@example.com ", "Quản Trị Viên")
        assert "/dat-lai-mat-khau#" in message
        assert db.scalar(select(User.role).where(User.email == "qt2@example.com")) == "admin"
        assert db.scalar(select(func.count()).select_from(PasswordReset)) == 1
    token = message.rsplit("#", 1)[1]
    assert client.post("/api/auth/reset-by-link", json={"token": token, "new_password": "matkhau-moi-456"}).status_code == 204
