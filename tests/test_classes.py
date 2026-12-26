CLASS = {"name": "DHKHMT19A", "term": 1, "school_year": "2026-2027"}


def test_teacher_creates_class_and_student_joins(client, make_user):
    teacher = make_user("gv@example.com", "teacher", "Nguyễn Minh Anh")
    student = make_user("hs@example.com", name="Hồ Quang Linh")

    created = client.post("/api/classes", json=CLASS, headers=teacher)
    assert created.status_code == 201
    code = created.json()["code"]
    assert len(code) == 6

    joined = client.post("/api/classes/join", json={"code": f"  {code.lower()} "}, headers=student)
    assert joined.status_code == 200
    assert joined.json()["code"] is None  # học sinh không thấy mã lớp
    assert joined.json()["teacher_name"] == "Nguyễn Minh Anh"

    assert client.post("/api/classes/join", json={"code": code}, headers=student).status_code == 409

    mine = client.get("/api/classes", headers=student).json()["items"]
    assert [item["name"] for item in mine] == ["DHKHMT19A"]

    detail = client.get(f"/api/classes/{created.json()['id']}", headers=teacher).json()
    assert detail["student_count"] == 1
    assert detail["members"][0]["email"] == "hs@example.com"


def test_student_cannot_create_and_wrong_code_is_rejected(client, make_user):
    student = make_user("hs@example.com")
    assert client.post("/api/classes", json=CLASS, headers=student).status_code == 403
    assert client.post("/api/classes/join", json={"code": "ZZZZZZ"}, headers=student).status_code == 404


def test_outsiders_cannot_see_class(client, make_user):
    teacher = make_user("gv@example.com", "teacher")
    other_teacher = make_user("gv2@example.com", "teacher")
    student = make_user("hs@example.com")
    class_id = client.post("/api/classes", json=CLASS, headers=teacher).json()["id"]
    assert client.get(f"/api/classes/{class_id}", headers=other_teacher).status_code == 404
    assert client.get(f"/api/classes/{class_id}", headers=student).status_code == 404
    assert client.patch(f"/api/classes/{class_id}", json={"name": "X"}, headers=other_teacher).status_code == 404


def test_new_code_replaces_old_one(client, make_user):
    teacher = make_user("gv@example.com", "teacher")
    student = make_user("hs@example.com")
    created = client.post("/api/classes", json=CLASS, headers=teacher).json()
    renewed = client.post(f"/api/classes/{created['id']}/code", headers=teacher).json()
    assert renewed["code"] != created["code"]
    assert client.post("/api/classes/join", json={"code": created["code"]}, headers=student).status_code == 404
    assert client.post("/api/classes/join", json={"code": renewed["code"]}, headers=student).status_code == 200


def test_remove_member_leave_update_and_delete(client, make_user):
    teacher = make_user("gv@example.com", "teacher")
    first = make_user("a@example.com")
    second = make_user("b@example.com")
    created = client.post("/api/classes", json=CLASS, headers=teacher).json()
    for headers in (first, second):
        client.post("/api/classes/join", json={"code": created["code"]}, headers=headers)

    members = client.get(f"/api/classes/{created['id']}", headers=teacher).json()["members"]
    assert client.delete(f"/api/classes/{created['id']}/members/{members[0]['id']}", headers=teacher).status_code == 204
    assert client.post(f"/api/classes/{created['id']}/leave", headers=second).status_code == 204
    assert client.get(f"/api/classes/{created['id']}", headers=teacher).json()["student_count"] == 0

    updated = client.patch(f"/api/classes/{created['id']}", json={"name": "DHKHMT19B", "term": 2}, headers=teacher).json()
    assert updated["name"] == "DHKHMT19B" and updated["term"] == 2 and updated["school_year"] == "2026-2027"

    assert client.delete(f"/api/classes/{created['id']}", headers=teacher).status_code == 204
    assert client.get("/api/classes", headers=teacher).json()["items"] == []
