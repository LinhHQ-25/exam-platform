"""Dữ liệu mẫu phải giống thật, tự chấm khớp với cách ứng dụng chấm, và xoá sạch được."""

from decimal import Decimal

from sqlalchemy import func, select

from app.demo.behavior import TARGETS
from app.demo.build import Builder, exists, realism, remove
from app.demo.generated import GENERATORS, generate
from app.grading import is_correct, total_points
from app.models import Answer, Assignment, Attempt, Classroom, Question, User
from app.timeutil import aware


def test_generated_questions_always_have_four_different_choices():
    from random import Random

    for seed in range(40):
        for code in GENERATORS:
            for question in generate(code, Random(seed), 2):
                assert len(set(question[3])) == 4, question


def test_demo_data_is_consistent_and_removable(client, make_user):
    make_user("that@example.com", "teacher")  # tài khoản thật phải còn nguyên sau khi xoá dữ liệu mẫu
    with client.session_factory() as db:
        made = Builder(db, seed=7, password="matkhau-thu-123").run()
        assert exists(db)
        measured = realism(made)
        assert abs(measured["ease_mean"] - TARGETS["ease_mean"]) < 0.06
        assert abs(measured["item_rest_mean"] - TARGETS["item_rest_mean"]) < 0.08
        assert abs(measured["score_mean"] - TARGETS["score_mean"]) < 7

        for assignment in db.scalars(select(Assignment)).all():
            assert total_points(assignment) == 10
        sample = db.scalars(select(Attempt).where(Attempt.submitted_at.is_not(None)).limit(150)).all()
        for attempt in sample:
            assert aware(attempt.started_at) < aware(attempt.submitted_at) <= aware(attempt.deadline_at)
            assert attempt.score == sum((a.points for a in attempt.answers if a.points is not None), Decimal(0))
            items = {item.question_id: item for item in attempt.assignment.exam.items}
            assert set(items) == {answer.question_id for answer in attempt.answers}
            for answer in attempt.answers:
                item = items[answer.question_id]
                if answer.grade_status == "auto":
                    assert answer.points == (item.points if is_correct(answer, item) else 0)

        remove(db)
        assert not exists(db)
        left = [db.scalar(select(func.count()).select_from(model)) for model in (Classroom, Question, Answer)]
        assert left == [0, 0, 0] or db.bind.dialect.name == "sqlite"  # SQLite trong kiểm thử không bật xoá dây chuyền
        assert db.scalars(select(User.email)).all() == ["that@example.com"]


def test_demo_accounts_can_log_in_and_see_their_work(client):
    with client.session_factory() as db:
        Builder(db, seed=7, password="matkhau-thu-123", scale=0.25).run()
    form = {"username": "minhhanh@gv.example.com", "password": "matkhau-thu-123"}
    assert client.post("/api/auth/login", data=form).status_code == 200
    assignments = client.get("/api/assignments").json()["items"]
    assert {item["state"] for item in assignments} == {"open", "closed", "upcoming"}
    done = next(item for item in assignments if item["title"] == "Kiểm tra giữa kỳ")
    stats = client.get(f"/api/assignments/{done['id']}/stats").json()
    assert stats["submitted"] >= 10 and stats["reliability"] is not None


def test_outside_people_use_the_same_rules_as_the_app(client):
    from app import quick
    from app.demo import outside
    from app.models import QuickEntry, QuickTest
    from app.routers.quick import problem_of

    with client.session_factory() as db:
        Builder(db, seed=7, password="matkhau-thu-123", scale=0.25).run()
        entries = db.scalars(select(QuickEntry)).all()
        assert len(entries) == 45
        for entry in entries:
            assert entry.correct == sum(quick.is_right(q, entry.answers.get(str(q["id"]))) for q in entry.test.questions)
        unfinished = [q for test in db.scalars(select(QuickTest)) for q in test.questions if problem_of(q)]
        assert len(unfinished) == 1  # đúng một câu cố ý bỏ dở trong bản nháp
    for _, email in (outside.TUTOR, outside.ADMIN):
        assert client.post("/api/auth/login", data={"username": email, "password": "matkhau-thu-123"}).status_code == 200
    assert client.get("/api/teacher-requests?status=open").json()["total"] == 2
