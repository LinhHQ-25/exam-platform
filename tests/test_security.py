from datetime import timedelta
from io import BytesIO
import zipfile

from openpyxl import load_workbook
from sqlalchemy import select, update

from app import account, ratelimit
from app.models import AuditLog, User, UserSession
from app.security import COOKIE
from app.timeutil import now
from tests.test_exam_flow import assign, iso, setup  # noqa: F401

PASSWORD = "matkhau-thu-123"


def register(client, email="sv@example.com", **extra):
    body = {"full_name": "Hồ Quang Linh", "email": email, "password": PASSWORD, **extra}
    return client.post("/api/auth/register", json=body)


def login(client, email="sv@example.com", password=PASSWORD):
    return client.post("/api/auth/login", data={"username": email, "password": password})


def test_cookie_session_lifecycle(client):
    assert client.get("/api/auth/session").json() == {"user": None}
    register(client, student_code=" sv2300127 ")
    response = login(client)
    cookie = response.headers["set-cookie"].lower()
    assert "httponly" in cookie and "samesite=strict" in cookie
    assert client.get("/api/auth/session").json()["user"]["student_code"] == "SV2300127"
    token = client.cookies[COOKIE]
    with client.session_factory() as db:
        stored = db.scalar(select(UserSession))
        assert token not in (stored.token_hash, stored.user_agent)  # database không giữ token gốc

    assert client.post("/api/auth/logout").status_code == 204
    # Token cũ mất hiệu lực trên máy chủ, không chỉ bị xoá khỏi trình duyệt.
    assert client.get("/api/auth/me", headers={"Authorization": f"Bearer {token}"}).status_code == 401


def test_https_uses_host_only_secure_cookie(client):
    register(client)
    client.base_url = "https://testserver"
    cookie = login(client).headers["set-cookie"]
    assert cookie.startswith("__Host-exam_session=") and "Secure" in cookie and "Path=/" in cookie
    assert "strict-transport-security" in client.get("/api/auth/session").headers


def test_foreign_site_cannot_write_with_cookie(client):
    register(client)
    login(client)
    body = {"full_name": "Tên Khác"}
    evil = client.patch("/api/auth/me", json=body, headers={"Origin": "https://trang-la.example"})
    assert evil.status_code == 403
    assert client.patch("/api/auth/me", json=body, headers={"Origin": "http://testserver"}).status_code == 200


def test_sessions_can_be_listed_and_closed(client):
    register(client)
    first = login(client).json()["access_token"]
    client.cookies.clear()  # thiết bị thứ hai
    second = login(client).json()["access_token"]
    client.cookies.clear()
    a, b = ({"Authorization": f"Bearer {token}"} for token in (first, second))
    sessions = client.get("/api/auth/sessions", headers=a).json()["items"]
    assert len(sessions) == 2 and sum(item["current"] for item in sessions) == 1
    other = next(item["id"] for item in sessions if not item["current"])
    assert client.delete(f"/api/auth/sessions/{other}", headers=a).status_code == 204
    assert client.get("/api/auth/me", headers=b).status_code == 401
    assert client.get("/api/auth/me", headers=a).status_code == 200


def test_password_change_logs_out_other_devices(client):
    register(client)
    old = login(client).json()["access_token"]
    client.cookies.clear()
    current = login(client).json()["access_token"]
    client.cookies.clear()
    body = {"current_password": PASSWORD, "new_password": "mat-khau-moi-456"}
    keep = {"Authorization": f"Bearer {current}"}
    assert client.post("/api/auth/change-password", json=body, headers=keep).status_code == 204
    assert client.get("/api/auth/me", headers={"Authorization": f"Bearer {old}"}).status_code == 401
    assert client.get("/api/auth/me", headers=keep).status_code == 200


def test_idle_session_expires(client):
    register(client)
    login(client)
    with client.session_factory() as db:
        db.scalar(select(UserSession)).expires_at = now() - timedelta(seconds=1)
        db.commit()
    assert client.get("/api/auth/me").status_code == 401


def test_password_guessing_is_slowed_down(client):
    register(client)
    register(client, "ban@example.com")
    for _ in range(8):
        assert login(client, password="sai-mat-khau").status_code == 401
    blocked = login(client)
    assert blocked.status_code == 429 and int(blocked.headers["retry-after"]) > 0
    assert login(client, "ban@example.com").status_code == 200  # người khác cùng mạng không bị ảnh hưởng
    with client.session_factory() as db:
        assert len(db.scalars(select(AuditLog).where(AuditLog.action == "login_failed")).all()) == 8


def test_class_code_guessing_is_slowed_down(client, make_user):
    student = make_user("sv@example.com")
    codes = [client.post("/api/classes/join", json={"code": f"AAAA{i:02d}"}, headers=student).status_code for i in range(16)]
    assert codes == [404] * 15 + [429]


def test_security_headers(client):
    headers = client.get("/api/auth/session").headers
    assert "frame-ancestors 'none'" in headers["content-security-policy"]
    assert "unsafe-eval'" not in headers["content-security-policy"].replace("'wasm-unsafe-eval'", "")
    assert headers["x-content-type-options"] == "nosniff" and headers["cache-control"] == "no-store"


def test_oversized_and_bomb_files_are_rejected(client, setup):  # noqa: F811
    s = setup
    url = f"/api/courses/{s['course']['id']}/documents"
    huge = client.post(url, files={"file": ("a.txt", b"a" * (16 * 1024 * 1024))}, headers=s["teacher"])
    assert huge.status_code == 413
    fake = client.post(url, files={"file": ("a.pdf", b"MZ" + b"x" * 500)}, headers=s["teacher"])
    assert fake.status_code == 422 and "phần mở rộng" in fake.json()["detail"]
    buffer = BytesIO()
    with zipfile.ZipFile(buffer, "w", zipfile.ZIP_DEFLATED) as archive:
        for index in range(3):
            archive.writestr(f"word/{index}.xml", b"0" * (50 * 1024 * 1024))
    bomb = client.post(url, files={"file": ("bom.docx", buffer.getvalue())}, headers=s["teacher"])
    assert bomb.status_code == 422 and "bung ra" in bomb.json()["detail"]


def test_export_does_not_run_formulas(client, setup, make_user):  # noqa: F811
    s = setup
    trick = make_user("ct@example.com", name='=HYPERLINK("http://xau.example","Bấm")')
    client.post("/api/classes/join", json={"code": s["classroom"]["code"]}, headers=trick)
    assignment = assign(client, s)
    exported = client.get(f"/api/assignments/{assignment['id']}/export", headers=s["teacher"])
    cells = [cell for row in load_workbook(BytesIO(exported.content)).active.iter_rows() for cell in row]
    assert not any(cell.data_type == "f" for cell in cells)
    assert any(str(cell.value).startswith("=HYPERLINK") for cell in cells)


def test_second_device_is_reported(client, setup):  # noqa: F811
    s = setup
    assignment = assign(client, s, proctoring=True)
    attempt = client.post(f"/api/assignments/{assignment['id']}/start", headers=s["student"]).json()
    other = {"Authorization": f"Bearer {login(client).json()['access_token']}"}
    client.cookies.clear()
    assert client.get(f"/api/attempts/{attempt['id']}", headers=other).status_code == 200
    assert client.get(f"/api/attempts/{attempt['id']}", headers=other).status_code == 200
    events = client.get(f"/api/attempts/{attempt['id']}/review", headers=s["teacher"]).json()["events"]
    assert [event["kind"] for event in events] == ["new_device"]
    fake = client.post(f"/api/attempts/{attempt['id']}/events", json={"kind": "new_device"}, headers=s["student"])
    assert fake.status_code == 422


def test_deleted_user_keeps_audit_trail(client):
    register(client)
    with client.session_factory() as db:
        db.delete(db.scalar(select(User)))
        db.commit()
        assert db.scalar(select(AuditLog)).action == "register"


def test_foreign_site_cannot_log_a_visitor_in(client):
    """Trang lạ không được lặng lẽ đăng nhập nạn nhân vào tài khoản của kẻ xấu."""
    register(client)
    form = {"username": "sv@example.com", "password": PASSWORD}
    evil = client.post("/api/auth/login", data=form, headers={"Origin": "https://trang-la.example"})
    assert evil.status_code == 403 and "set-cookie" not in evil.headers


def test_one_account_attacked_from_many_addresses(client, monkeypatch):
    register(client)
    login(client)  # địa chỉ quen của chủ tài khoản
    client.cookies.clear()
    monkeypatch.setattr(ratelimit.login_account, "limit", 3)
    with client.session_factory() as db:
        for _ in range(3):
            ratelimit.login_account.hit(db, "sv@example.com")
    assert login(client).status_code == 200
    with client.session_factory() as db:
        db.execute(update(UserSession).values(ip="10.0.0.9"))
        db.commit()
    assert login(client).status_code == 429


def test_strange_paths_are_not_server_errors(client):
    for path in ("/%00", "/" + "a" * 5000, "/..%2f..%2f.env", "/assets/../../.env", "/api/%00"):
        response = client.get(path)
        assert response.status_code in (200, 404, 422), path
        assert "SECRET_KEY" not in response.text


def test_locked_account_is_shut_out_everywhere(client):
    register(client)
    token = {"Authorization": f"Bearer {login(client).json()['access_token']}"}
    client.cookies.clear()
    with client.session_factory() as db:
        assert "đăng xuất 1 thiết bị" in account.run(db, "khoa", "SV@example.com")
    assert client.get("/api/auth/me", headers=token).status_code == 401
    assert login(client).status_code == 403
    with client.session_factory() as db:
        account.run(db, "mo-khoa", "sv@example.com")
        assert "/dat-lai-mat-khau#" in account.run(db, "dat-lai", "sv@example.com")
    assert login(client).status_code == 200


def test_signing_in_again_replaces_the_old_session(client):
    register(client)
    first = login(client).json()["access_token"]
    second = login(client).json()["access_token"]  # cùng trình duyệt, còn cookie của phiên trước
    client.cookies.clear()
    assert client.get("/api/auth/me", headers={"Authorization": f"Bearer {first}"}).status_code == 401
    assert client.get("/api/auth/me", headers={"Authorization": f"Bearer {second}"}).status_code == 200
