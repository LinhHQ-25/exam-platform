"""Bài kiểm tra viết trên giấy trong dữ liệu mẫu: vài sinh viên nộp ảnh chụp, số còn lại gõ thẳng vào ô.

Ảnh trong thư mục bai-viet-tay do phần mềm vẽ bằng phông chữ viết tay có giấy phép mở (SIL OFL), không phải bài của
người thật. Phần lớn bài nộp ảnh được để ở trạng thái chờ duyệt để có cái mà chấm thử.
"""

from datetime import timedelta
from decimal import Decimal
from pathlib import Path
from random import Random

from app.demo import behavior
from app.models import Answer, AnswerPhoto, Assignment, Attempt, Exam, ExamQuestion
from app.pictures import shape_of

FOLDER = Path(__file__).parent / "bai-viet-tay"
COURSE = "CSDL301"
TITLE = "Kiểm tra viết chương 4 và 5"
TOPICS = ("3NF", "ACID")
# Mỗi dòng là một sinh viên: ảnh của câu 1 và câu 2. Viết cả hai câu trên một trang thì cùng một ảnh nộp cho cả hai.
PAGES = [
    (["bai-1-cau-1"], ["bai-1-cau-2"]),
    (["bai-2"], ["bai-2"]),
    (["bai-3-cau-1"], ["bai-3-cau-2"]),
    (["bai-4"], ["bai-4"]),
    (["bai-5"], ["bai-5"]),
]
GRADED = {0: ["Đủ hai điều kiện, ví dụ đúng và biết cách tách bảng.", "Đủ bốn tính chất, ví dụ chuyển tiền dễ hiểu."]}


def add_written(builder) -> None:
    rng = Random(f"viet-tay|{builder.seed}")
    db, course = builder.db, builder.courses[COURSE]
    questions = [next(q for q, _ in builder.banks[COURSE] if q.kind == "essay" and topic in q.content) for topic in TOPICS]
    opens = builder.at(-4, 13)
    exam = Exam(
        course_id=course.id, teacher_id=course.teacher_id, title=f"{TITLE} - {course.name}",
        description="Làm ra giấy rồi chụp lại, hoặc gõ trực tiếp. Không sử dụng tài liệu.",
        created_at=opens - timedelta(days=6), updated_at=opens - timedelta(days=6),
        items=[ExamQuestion(question_id=question.id, position=i, points=Decimal(5)) for i, question in enumerate(questions)],
    )  # fmt: skip
    db.add(exam)
    db.flush()
    classroom, members = next(pair for pair in builder.classes if pair[0].course_id == course.id)
    assignment = Assignment(
        exam_id=exam.id, class_id=classroom.id, title=TITLE, opens_at=opens, closes_at=opens + timedelta(minutes=45),
        duration_minutes=40, show_result="after_close", allow_photos=True, created_at=opens - timedelta(days=3),
    )  # fmt: skip
    db.add(assignment)
    db.flush()

    present = [user for user in members if rng.random() >= 0.04]
    writers = dict(zip(rng.sample([user.id for user in present], len(PAGES)), range(len(PAGES))))
    for user in present:
        started = opens + timedelta(seconds=rng.uniform(10, 240))
        submitted = started + timedelta(minutes=rng.uniform(17, 39))
        attempt = Attempt(
            assignment_id=assignment.id, student_id=user.id, started_at=started, deadline_at=started + timedelta(minutes=40),
            submitted_at=submitted, question_order=[question.id for question in questions],
            choice_order={str(question.id): [] for question in questions}, score=Decimal(0),
        )  # fmt: skip
        db.add(attempt)
        db.flush()
        paper = writers.get(user.id)
        for number, question in enumerate(questions):
            moment = started + (submitted - started) * (0.45 + 0.5 * number)
            answer = Answer(attempt_id=attempt.id, question_id=question.id, choice_ids=[], text="", saved_at=moment, photo_count=0)
            if paper is None:
                write(builder, rng, user, question, answer)
            else:
                attach(db, rng, attempt, answer, PAGES[paper][number], moment)
                if paper in GRADED:
                    answer.points, answer.grade_status, answer.feedback = Decimal(5), "reviewed", GRADED[paper][number]
                else:
                    answer.points, answer.grade_status = None, "needs_review"
                builder.count("ảnh bài viết tay", answer.photo_count)
            attempt.answers.append(answer)
        attempt.score = sum((answer.points for answer in attempt.answers if answer.points is not None), Decimal(0))
        if all(answer.grade_status == "reviewed" for answer in attempt.answers):
            attempt.scored_at = min(submitted + timedelta(hours=rng.uniform(3, 40)), builder.now)
    builder.count("bài giao")
    builder.count("bài làm", len(present))
    builder.count("câu trả lời", len(present) * len(questions))


def write(builder, rng: Random, user, question, answer: Answer) -> None:
    person, components = builder.people[user.id], builder.essays[question.id]
    levels = behavior.essay_levels(rng, person.theta(COURSE, rng), question.difficulty, len(components))
    answer.text = behavior.write_essay(rng, person, components, levels)
    answer.grade_status = "reviewed"
    if answer.text.strip():
        points = 5 * behavior.essay_share(components, levels)
        answer.points = (Decimal(str(points)) * 4).quantize(Decimal(1)) / 4
        answer.feedback = behavior.essay_feedback(components, levels)
    else:
        answer.points, answer.feedback = Decimal(0), "Không có bài làm."


def attach(db, rng: Random, attempt: Attempt, answer: Answer, names: list[str], moment) -> None:
    for position, name in enumerate(names, start=1):
        raw = (FOLDER / f"{name}.webp").read_bytes()
        shape = shape_of(raw)
        db.add(
            AnswerPhoto(
                id=f"{rng.getrandbits(128):032x}", attempt_id=attempt.id, question_id=answer.question_id, position=position,
                media_type=shape.media_type, width=shape.width, height=shape.height, size=len(raw), created_at=moment, content=raw,
            )  # fmt: skip
        )
        answer.photo_count += 1
