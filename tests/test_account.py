"""Xác nhận email, xác thực hai lớp, dữ liệu cá nhân và đóng tài khoản."""

from app import totp
from app.models import Attempt, PracticeRecord, SecondFactor, User
from tests.test_exam_flow import assign, setup  # noqa: F401
from tests.test_public import ask, confirmed, outbox, renew  # noqa: F401
from tests.test_security import PASSWORD, login, register


def signed(client, email="sv@example.com") -> dict:
    token = login(client, email).json()["access_token"]
    client.cookies.clear()
    return {"Authorization": f"Bearer {token}"}


# ---------- Email ----------


def test_email_changes_only_after_the_new_address_answers(client, outbox):  # noqa: F811
    confirmed(client, outbox)
    confirmed(client, outbox, "da-co@example.com")
    me = signed(client)
    url, confirm = "/api/account/email", "/api/account/email/confirm"
    assert client.post(url, json={"email": "moi@example.com", "password": "sai-mat-khau"}, headers=me).status_code == 400
    assert client.post(url, json={"email": "moi@example.com", "password": PASSWORD}, headers=me).json()["email"] == "sv@example.com"
    to, code = outbox[0]
    assert to == "moi@example.com"
    ask(client)
    old = outbox[-1][1]  # mã đặt lại mật khẩu gửi tới hộp thư cũ
    assert client.post(confirm, json={"purpose": "verify", "code": code}, headers=me).status_code == 400
    changed = client.post(confirm, json={"purpose": "change", "code": code}, headers=me).json()
    assert changed["email"] == "moi@example.com" and changed["email_verified_at"]
    assert outbox[-1][0] == "sv@example.com"  # báo cho địa chỉ cũ biết
    assert renew(client, old, email="moi@example.com").status_code == 400
    # Địa chỉ đã có chủ thì không lộ ngay, tới bước nhập mã mới bị từ chối.
    assert client.post(url, json={"email": "da-co@example.com", "password": PASSWORD}, headers=me).status_code == 200
    assert client.post(confirm, json={"purpose": "change", "code": outbox[-1][1]}, headers=me).status_code == 409


def test_accounts_from_before_mail_was_on_are_not_locked_out(client, monkeypatch, request):
    register(client)
    outbox = request.getfixturevalue("outbox")  # noqa: F811
    me = signed(client)
    assert client.get("/api/auth/me", headers=me).json()["email_verified_at"] is None
    assert client.post("/api/account/email/verify", headers=me).status_code == 204
    done = client.post("/api/account/email/confirm", json={"purpose": "verify", "code": outbox[-1][1]}, headers=me)
    assert done.json()["email_verified_at"] and client.post("/api/account/email/verify", headers=me).status_code == 409


def test_without_mail_the_address_changes_at_once(client):
    register(client)
    me = signed(client)
    assert client.post("/api/account/email/verify", headers=me).status_code == 409
    changed = client.post("/api/account/email", json={"email": "Moi@example.com", "password": PASSWORD}, headers=me).json()
    assert changed["email"] == "moi@example.com" and changed["email_verified_at"] is None
    assert login(client, "moi@example.com").status_code == 200


# ---------- Xác thực hai lớp ----------


def test_codes_match_the_published_vectors(monkeypatch):
    """Ví dụ trong RFC 6238, phụ lục B, lấy sáu số cuối."""
    monkeypatch.setattr(totp, "secret_of", lambda salt: b"12345678901234567890")
    for seconds, code in ((59, "287082"), (1111111109, "081804"), (1234567890, "005924"), (20000000000, "353130")):
        assert totp.code_at("", seconds // totp.STEP) == code


def turn_on(client, me) -> tuple[str, list[str]]:
    assert client.post("/api/account/second-factor/setup", json={"password": "sai"}, headers=me).status_code == 400
    made = client.post("/api/account/second-factor/setup", json={"password": PASSWORD}, headers=me).json()
    assert made["link"].startswith("otpauth://totp/Exam%20Platform%3A") and made["secret"] in made["link"]
    with client.session_factory() as db:
        salt = db.query(SecondFactor).one().salt
    assert made["secret"] not in salt
    assert login(client).status_code == 200  # chưa nhập mã thì chưa bật, không ai bị khoá ngoài
    client.cookies.clear()
    assert client.post("/api/account/second-factor/confirm", json={"code": "000000"}, headers=me).status_code == 400
    code = totp.code_at(salt, totp.current_step())
    codes = client.post("/api/account/second-factor/confirm", json={"code": code}, headers=me).json()["codes"]
    return salt, codes


def with_code(client, code: str):
    client.cookies.clear()
    return client.post("/api/auth/login", data={"username": "sv@example.com", "password": PASSWORD, "otp": code})


def test_second_factor_guards_the_login(client):
    register(client)
    me, other = signed(client), signed(client)
    salt, codes = turn_on(client, me)
    assert client.get("/api/auth/me", headers=other).status_code == 401  # thiết bị khác phải đăng nhập lại
    asked = login(client)
    assert asked.status_code == 401 and asked.json()["code"] == "second_factor_required"
    assert login(client, password="sai-mat-khau").json()["code"] == "unauthenticated"  # sai mật khẩu thì không lộ là có bật
    assert with_code(client, "123").json()["code"] == "second_factor_wrong"
    used = totp.code_at(salt, totp.current_step())
    assert with_code(client, used).status_code == 401  # mã đã dùng lúc bật
    following = totp.code_at(salt, totp.current_step() + 1)
    assert with_code(client, f" {following[:3]} {following[3:]} ").status_code == 200
    assert with_code(client, following).status_code == 401
    assert with_code(client, codes[0].upper()).status_code == 200
    assert with_code(client, codes[0]).status_code == 401  # mỗi mã khôi phục dùng một lần
    assert client.get("/api/account/second-factor", headers=me).json()["recovery_left"] == len(codes) - 1

    url = "/api/account/second-factor/disable"
    assert client.post(url, json={"password": PASSWORD}, headers=me).json()["code"] == "second_factor_required"
    assert client.post(url, json={"password": PASSWORD, "code": codes[1]}, headers=me).status_code == 204
    assert login(client).status_code == 200


def test_guessing_codes_is_limited_per_account(client):
    register(client)
    me = signed(client)
    turn_on(client, me)
    # Một mã sai lúc bật đã tính là một lần.
    assert [with_code(client, "000000").status_code for _ in range(11)] == [401] * 9 + [429] * 2


# ---------- Dữ liệu cá nhân ----------


def test_tutor_can_use_a_teacher_code_later(client, make_user):
    import os

    tutor = make_user("gs@example.com", "tutor")
    proof = {"files": ("the.png", b"\x89PNG\r\n\x1a\n" + b"0" * 50)}
    client.post("/api/teacher-requests", data={"workplace": "Trường ĐH Khác"}, files=proof, headers=tutor)
    assert client.post("/api/account/teacher-code", json={"code": "sai"}, headers=tutor).status_code == 403
    changed = client.post("/api/account/teacher-code", json={"code": os.environ["TEACHER_CODE"]}, headers=tutor)
    assert changed.json()["role"] == "teacher"
    assert client.post("/api/courses", json={"name": "Toán rời rạc"}, headers=tutor).status_code == 201


def practise(client, s) -> None:
    course = s["course"]["id"]
    client.put(f"/api/courses/{course}/practice", json={"open": True}, headers=s["teacher"])
    picked = {"question_id": s["single"]["id"], "choice_ids": [s["single"]["choices"][1]["id"]]}
    assert client.post(f"/api/practice/{course}/answers", json=picked, headers=s["student"]).status_code == 200


def test_own_data_can_be_downloaded(client, setup):  # noqa: F811
    s = setup
    practise(client, s)
    assignment = assign(client, s, show_result="never")
    attempt = client.post(f"/api/assignments/{assignment['id']}/start", headers=s["student"]).json()
    client.post(f"/api/attempts/{attempt['id']}/submit", headers=s["student"])
    data = client.get("/api/account/data", headers=s["student"]).json()
    assert data["tai_khoan"]["ho_ten"] == "Hồ Quang Linh" and len(data["lop_dang_hoc"]) == 1
    assert data["bai_da_lam"][0]["nop_luc"] and data["bai_da_lam"][0]["diem_thang_10"] is None  # điểm chưa công bố vẫn kín
    assert data["on_tap"] == [{"hoc_phan": "Cơ sở dữ liệu", "so_cau": 1, "lan_cuoi_dung": 0, "so_luot": 1}]
    assert "password" not in str(data) and "$argon2" not in str(data)


def test_closing_an_account_keeps_only_the_gradebook(client, setup):  # noqa: F811
    s = setup
    practise(client, s)
    url = "/api/account/close"
    assert client.post(url, json={"password": "matkhau-thu-123"}, headers=s["teacher"]).status_code == 409  # còn lớp phụ trách
    assignment = assign(client, s)
    attempt = client.post(f"/api/assignments/{assignment['id']}/start", headers=s["student"]).json()
    client.post(f"/api/attempts/{attempt['id']}/submit", headers=s["student"])
    assert client.post(url, json={"password": "sai"}, headers=s["student"]).status_code == 400
    assert client.post(url, json={"password": "matkhau-thu-123"}, headers=s["student"]).status_code == 204
    assert client.get("/api/auth/me", headers=s["student"]).status_code == 401
    assert login(client, "sv@example.com", "matkhau-thu-123").status_code == 401
    row = client.get(f"/api/assignments/{assignment['id']}/attempts", headers=s["teacher"]).json()["items"][0]
    assert row["full_name"] == "Hồ Quang Linh" and "sv@example.com" not in row["email"]
    with client.session_factory() as db:
        assert db.query(PracticeRecord).count() == 0


def test_unused_accounts_disappear_completely(client, make_user):
    tutor, teacher = make_user("gs@example.com", "tutor"), make_user("gv@example.com", "teacher")
    course = client.post("/api/courses", json={"name": "Toán rời rạc"}, headers=teacher).json()
    question = {"kind": "single", "content": "Câu?", "choices": [{"content": "A", "is_correct": True}, {"content": "B"}]}
    client.post(f"/api/courses/{course['id']}/questions", json=question, headers=teacher)
    for who in (tutor, teacher):
        assert client.post("/api/account/close", json={"password": "matkhau-thu-123"}, headers=who).status_code == 204
    with client.session_factory() as db:
        assert db.query(User).count() == 0 and db.query(Attempt).count() == 0
