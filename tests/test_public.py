"""Phần công khai và đặt lại mật khẩu."""

import re

import pytest

from app import mailer, samples
from app.routers import site
from tests.test_security import PASSWORD, login, register


@pytest.fixture
def outbox(monkeypatch):
    letters = []
    monkeypatch.setattr(mailer, "enabled", lambda: True)
    monkeypatch.setattr(mailer, "send", lambda to, subject, body, highlight="": letters.append((to, highlight or body)))
    return letters


def ask(client, email="sv@example.com"):
    return client.post("/api/auth/forgot-password", json={"email": email})


def confirmed(client, outbox, email="sv@example.com") -> None:
    """Đăng ký và nhập đúng mã trong thư."""
    assert register(client, email).json()["needs_code"] is True
    assert client.post("/api/auth/verify-email", json={"email": email, "code": outbox[-1][1], "password": PASSWORD}).status_code == 204
    outbox.clear()


def renew(client, code: str, password="mat-khau-moi-456", email="sv@example.com"):
    return client.post("/api/auth/reset-password", json={"email": email, "code": code, "new_password": password})


def test_registration_ends_with_the_code_in_the_letter(client, outbox):
    assert register(client).json()["needs_code"] is True
    to, code = outbox[0]
    assert to == "sv@example.com" and re.fullmatch(r"\d{6}", code)
    early = login(client)
    assert early.status_code == 403 and early.json()["code"] == "email_unverified"
    assert login(client, password="sai-mat-khau").json()["code"] == "unauthenticated"  # sai mật khẩu thì không lộ trạng thái

    def send(email, code):
        return client.post("/api/auth/verify-email", json={"email": email, "code": code, "password": PASSWORD})

    assert send("sv@example.com", "12345").status_code == 422
    assert send("la@example.com", code).json()["code"] == "wrong_code"
    assert send("SV@example.com", f"{code[:3]} {code[3:]}").status_code == 204
    assert send("sv@example.com", code).status_code == 400  # mỗi mã dùng một lần
    assert login(client).status_code == 200


def test_a_code_dies_after_five_wrong_guesses(client, outbox):
    register(client)
    code = outbox[0][1]
    wrong = f"{(int(code) + 1) % 10**6:06d}"
    body = {"email": "sv@example.com", "password": PASSWORD}
    assert [client.post("/api/auth/verify-email", json=body | {"code": wrong}).status_code for _ in range(5)] == [400] * 5
    assert client.post("/api/auth/verify-email", json=body | {"code": code}).status_code == 400
    assert client.post("/api/auth/resend-code", json={"email": "sv@example.com"}).status_code == 204
    assert client.post("/api/auth/verify-email", json=body | {"code": outbox[-1][1]}).status_code == 204


def test_unproven_registration_can_be_replaced_by_the_real_owner(client, outbox):
    register(client, full_name="Kẻ Mượn Email")
    stolen = outbox[-1][1]
    again = register(client, password="mat-khau-cua-chu-789")
    assert again.status_code == 201 and again.json()["full_name"] == "Hồ Quang Linh"
    body = {"email": "sv@example.com", "password": "mat-khau-cua-chu-789"}
    assert client.post("/api/auth/verify-email", json=body | {"code": stolen}).status_code == 400
    assert client.post("/api/auth/verify-email", json=body | {"code": outbox[-1][1]}).status_code == 204
    assert login(client).status_code == 401 and login(client, password="mat-khau-cua-chu-789").status_code == 200
    assert register(client).status_code == 409  # đã có chủ thì không đè được nữa


def test_owner_never_confirms_a_password_set_by_someone_else(client, outbox):
    register(client, password="mat-khau-cua-chu-789")
    register(client, password="mat-khau-ke-xau-123")  # chen vào lúc chủ hộp thư đang chờ mã; thư mới vẫn tới chủ
    body = {"email": "sv@example.com", "code": outbox[-1][1], "password": "mat-khau-cua-chu-789"}
    refused = client.post("/api/auth/verify-email", json=body)
    assert refused.status_code == 409 and refused.json()["code"] == "registration_replaced"
    assert client.post("/api/auth/verify-email", json=body | {"password": "mat-khau-ke-xau-123"}).status_code == 400  # mã đã bỏ
    assert login(client, password="mat-khau-ke-xau-123").status_code == 403


def test_registration_is_not_overwritten_when_no_code_can_be_sent(client, outbox):
    for number in range(5):
        assert register(client, password=f"mat-khau-lan-thu-{number}").status_code == 201
    assert register(client, password="mat-khau-lan-thu-5").status_code == 429
    body = {"email": "sv@example.com", "code": outbox[-1][1], "password": "mat-khau-lan-thu-4"}
    assert client.post("/api/auth/verify-email", json=body).status_code == 204


def test_reset_code_works_once_and_closes_every_session(client, outbox):
    confirmed(client, outbox)
    old = {"Authorization": f"Bearer {login(client).json()['access_token']}"}
    client.cookies.clear()
    assert ask(client).status_code == 204
    code = outbox[0][1]
    assert renew(client, code, "12345678").json()["errors"][0]["field"] == "new_password"  # mật khẩu yếu không làm mất mã
    assert renew(client, code).status_code == 204
    assert client.get("/api/auth/me", headers=old).status_code == 401
    assert login(client).status_code == 401 and login(client, password="mat-khau-moi-456").status_code == 200
    assert renew(client, code).status_code == 400


def test_reset_does_not_reveal_accounts_and_is_limited(client, outbox):
    confirmed(client, outbox)
    assert ask(client, "la@example.com").status_code == 204 and outbox == []
    assert renew(client, "123456", email="la@example.com").json()["code"] == "wrong_code"
    assert [ask(client).status_code for _ in range(7)] == [204] * 7
    assert len(outbox) == 4  # cùng với mã đăng ký là năm thư trong một giờ, quá thì không gửi thêm
    assert renew(client, outbox[0][1]).status_code == 400 and renew(client, outbox[-1][1]).status_code == 204


def test_codes_expire(client, outbox):
    from datetime import timedelta

    from app.models import EmailCode

    confirmed(client, outbox)
    ask(client)
    with client.session_factory() as db:
        db.query(EmailCode).one().expires_at -= timedelta(minutes=16)
        db.commit()
    assert renew(client, outbox[-1][1]).status_code == 400


def test_without_mail_nobody_waits_for_a_code(client):
    assert register(client).json()["needs_code"] is False
    assert login(client).status_code == 200
    assert ask(client).status_code == 409
    assert client.post("/api/auth/resend-code", json={"email": "sv@example.com"}).status_code == 409


def test_common_passwords_are_refused(client):
    for bad in ("12345678", "Password1", "matkhau123", "aaaaaaaaaa", "sinhvien01"):
        response = register(client, "sinhvien01@example.com", password=bad)
        assert response.status_code == 422 and response.json()["errors"][0]["field"] == "password", bad
    assert register(client, password=PASSWORD).status_code == 201


def test_samples_come_from_the_database(client):
    with client.session_factory() as db:
        assert samples.seed(db) == 3 and samples.seed(db) == 0
    listed = client.get("/api/samples").json()
    detail = client.get(f"/api/samples/{listed['items'][0]['slug']}").json()
    assert detail["question_count"] == len(detail["questions"]) == 6
    url = f"/api/samples/{detail['slug']}/results"
    right = {str(at): question["answers"] for at, question in enumerate(detail["questions"])}
    full = client.post(url, json={"picks": right}).json()
    assert full == {"correct": 6, "total": 6, "score10": "10.00", "spread": [0, 0, 0, 0, 1], "taken": 1}
    blank = client.post(url, json={"picks": {at: [] for at in right}}).json()
    assert blank["correct"] == 0 and blank["spread"] == [1, 0, 0, 0, 1]
    assert client.post(url, json={"picks": {"99": [0]}}).status_code == 422
    assert client.get("/api/samples/khong-co").status_code == 404


def test_site_figures_are_counted(client, make_user):
    site._cache.clear()
    make_user("gv@example.com", "teacher")
    make_user("sv@example.com")
    figures = client.get("/api/site").json()
    assert figures["teachers"] == 1 and figures["students"] == 1 and figures["mail"] is False
    site._cache.clear()
