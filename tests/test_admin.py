"""Trang quản trị: tìm tài khoản, khoá, cấp đường dẫn, đổi vai trò, nhật ký."""

import pytest

from tests.test_access import make_admin
from tests.test_exam_flow import assign, setup  # noqa: F401

PASSWORD = "matkhau-thu-123"


@pytest.fixture
def admin(client):
    return make_admin(client)


def find(client, admin, **params) -> list[dict]:
    return client.get("/api/admin/users", params=params, headers=admin).json()["items"]


def test_accounts_are_found_by_name_email_and_state(client, setup, admin):  # noqa: F811
    assert [row["email"] for row in find(client, admin, q="quang linh")] == ["sv@example.com"]
    assert [row["teaching"] for row in find(client, admin, role="teacher")] == [1]
    assert find(client, admin, q="100%") == [] and find(client, admin, locked=True) == []
    assert client.get("/api/admin/users", headers=setup["teacher"]).status_code == 403


def test_locking_signs_out_at_once_and_can_be_undone(client, setup, admin):  # noqa: F811
    target = find(client, admin, q="sv@example.com")[0]["id"]
    url = f"/api/admin/users/{target}"
    assert client.post(f"{url}/lock", json={"reason": "  "}, headers=admin).status_code == 422
    assert client.post(f"{url}/lock", json={"reason": "Mượn tài khoản thi hộ"}, headers=admin).json()["locked_at"]
    assert client.get("/api/auth/me", headers=setup["student"]).status_code == 401
    refused = client.post("/api/auth/login", data={"username": "sv@example.com", "password": PASSWORD})
    assert refused.status_code == 403 and "khoá" in refused.json()["detail"]
    assert client.post(f"{url}/reset-link", headers=admin).status_code == 409
    assert client.post(f"{url}/unlock", headers=admin).json()["locked_at"] is None
    assert client.post("/api/auth/login", data={"username": "sv@example.com", "password": PASSWORD}).status_code == 200
    logs = client.get(f"/api/admin/logs?user_id={target}", headers=admin).json()["items"]
    locked = next(row for row in logs if row["action"] == "account_locked")
    assert locked["detail"]["reason"] == "Mượn tài khoản thi hộ" and locked["actor"] == "Quản Trị" and locked["subject"] == "Hồ Quang Linh"


def test_reset_link_lets_the_owner_choose_a_password(client, setup, admin):  # noqa: F811
    target = find(client, admin, q="sv@example.com")[0]["id"]
    link = client.post(f"/api/admin/users/{target}/reset-link", headers=admin).json()["link"]
    body = {"token": link.split("#")[1], "new_password": "mat-khau-moi-456"}
    assert client.post("/api/auth/reset-by-link", json=body).status_code == 204
    # Đường dẫn quản trị viên đưa tận tay không chứng minh được ai đọc hộp thư.
    assert find(client, admin, q="sv@example.com")[0]["email_verified_at"] is None


def test_admin_lets_in_someone_whose_letter_never_came(client, admin, monkeypatch):
    from app import mailer
    from tests.test_security import login, register

    monkeypatch.setattr(mailer, "enabled", lambda: True)
    monkeypatch.setattr(mailer, "send", lambda *args, **more: None)
    register(client)
    assert login(client).status_code == 403
    row = find(client, admin, q="sv@example.com")[0]
    assert row["waiting_code"] is True
    assert client.post(f"/api/admin/users/{row['id']}/confirm-email", headers=admin).json()["waiting_code"] is False
    assert login(client).status_code == 200
    assert client.post(f"/api/admin/users/{row['id']}/confirm-email", headers=admin).status_code == 409


def test_admins_cannot_touch_each_other(client, admin):
    me = find(client, admin, role="admin")[0]["id"]
    for action, body in (("lock", {"reason": "Thử khoá"}), ("reset-link", None), ("role", {"role": "student"}), ("second-factor/reset", None)):
        assert client.post(f"/api/admin/users/{me}/{action}", json=body, headers=admin).status_code == 409


def test_wrong_role_can_be_fixed_before_any_data_exists(client, setup, admin, make_user):  # noqa: F811
    make_user("nham@example.com", name="Trần Chọn Nhầm")
    new, used = (find(client, admin, q=email)[0]["id"] for email in ("nham@example.com", "sv@example.com"))
    assert client.post(f"/api/admin/users/{new}/role", json={"role": "teacher"}, headers=admin).json()["role"] == "teacher"
    assert client.post(f"/api/admin/users/{used}/role", json={"role": "teacher"}, headers=admin).status_code == 409
    assert client.post(f"/api/admin/users/{new}/role", json={"role": "admin"}, headers=admin).status_code == 422


def test_status_counts_work_in_progress(client, setup, admin):  # noqa: F811
    s = setup
    assignment = assign(client, s)
    client.post(f"/api/assignments/{assignment['id']}/start", headers=s["student"])
    status = client.get("/api/admin/status", headers=admin).json()
    assert (status["teachers"], status["students"], status["working"], status["mail"]) == (1, 1, 1, False)
