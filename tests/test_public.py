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
    monkeypatch.setattr(mailer, "send", lambda to, subject, body: letters.append((to, body)))
    return letters


def ask(client, email="sv@example.com"):
    return client.post("/api/auth/forgot-password", json={"email": email})


def token_in(letter) -> str:
    return re.search(r"/dat-lai-mat-khau#(\S+)", letter[1]).group(1)


def test_reset_link_works_once_and_closes_every_session(client, outbox):
    register(client)
    old = {"Authorization": f"Bearer {login(client).json()['access_token']}"}
    client.cookies.clear()
    assert ask(client).status_code == 204
    body = {"token": token_in(outbox[0]), "new_password": "mat-khau-moi-456"}
    assert client.post("/api/auth/reset-password", json=body).status_code == 204
    assert client.get("/api/auth/me", headers=old).status_code == 401
    assert login(client).status_code == 401 and login(client, password="mat-khau-moi-456").status_code == 200
    assert client.post("/api/auth/reset-password", json=body).status_code == 409


def test_reset_does_not_reveal_accounts_and_is_limited(client, outbox):
    register(client)
    assert ask(client, "la@example.com").status_code == 204 and outbox == []
    assert [ask(client).status_code for _ in range(5)] == [204] * 5
    assert len(outbox) == 3  # quá ba lần trong một giờ thì không gửi thêm thư
    first, last = token_in(outbox[0]), token_in(outbox[-1])
    assert client.post("/api/auth/reset-password", json={"token": first, "new_password": "mat-khau-moi-456"}).status_code == 409
    assert client.post("/api/auth/reset-password", json={"token": last, "new_password": "mat-khau-moi-456"}).status_code == 204


def test_reset_is_refused_when_mail_is_off(client):
    assert ask(client).status_code == 409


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
