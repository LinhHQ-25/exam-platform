"""Ghi dữ liệu mẫu vào database: một khoa, bốn giảng viên, 16 lớp học phần, gần hết một học kỳ."""

import json
import math
from collections import defaultdict
from dataclasses import dataclass, field
from datetime import datetime, timedelta, timezone
from decimal import ROUND_HALF_UP, Decimal
from pathlib import Path
from random import Random

from sqlalchemy import delete, insert, or_, select, update
from sqlalchemy.orm import Session

from app.demo import bank_a, bank_b, behavior, outside, people
from app.demo.generated import generate
from app.demo.written import add_written
from app.models import (
    Answer,
    Appeal,
    Assignment,
    Attempt,
    AuditLog,
    Choice,
    ClassMember,
    Classroom,
    Course,
    CourseDocument,
    DocumentChunk,
    Exam,
    ExamQuestion,
    PracticeRecord,
    ProctorEvent,
    Question,
    User,
)
from app.retrieval import chunk_text
from app.security import hash_password

VIETNAM = timezone(timedelta(hours=7))
TEACHER_DOMAIN, STUDENT_DOMAIN = "gv.example.com", "sv.example.com"
BANKS = {bank[1]: bank for bank in (bank_a.CSDL, bank_a.MMT, bank_a.CTDL, bank_a.HDH, bank_b.OOP, bank_b.TRR, bank_b.HM, bank_b.CNPM)}
ASCII = behavior.STRIP


@dataclass
class Plan:
    """Một lượt kiểm tra trong học kỳ. `day` tính từ hôm nay, số âm là đã qua."""

    title: str
    day: int
    chapters: tuple[int, int]
    choice_count: int
    choice_points: str
    essay_count: int
    minutes: int
    proctoring: bool
    show_result: str
    allow_review: bool
    absent: float


PLANS = [
    Plan("Kiểm tra thường kỳ 1", -82, (0, 2), 20, "0.5", 0, 25, False, "after_submit", True, 0.04),
    Plan("Kiểm tra giữa kỳ", -45, (0, 3), 20, "0.3", 2, 60, True, "after_close", True, 0.02),
    Plan("Kiểm tra thường kỳ 2", -11, (2, 4), 16, "0.5", 1, 40, True, "after_close", False, 0.04),
    Plan("Ôn tập cuối kỳ", -1, (0, 4), 20, "0.5", 0, 30, False, "after_submit", False, 0.5),
    Plan("Kiểm tra cuối kỳ", 6, (0, 4), 24, "0.25", 2, 75, True, "after_close", False, 0.0),
]


@dataclass
class Made:
    """Kết quả để in ra và để kiểm tra mức độ giống thật."""

    counts: dict[str, int] = field(default_factory=dict)
    logins: list[tuple[str, str]] = field(default_factory=list)
    behavior_labels: list[dict] = field(default_factory=list)
    essay_labels: list[dict] = field(default_factory=list)
    responses: dict[int, list[tuple[float, dict[int, float]]]] = field(default_factory=lambda: defaultdict(list))


def quarter(value: float, maximum: Decimal) -> Decimal:
    points = (Decimal(str(value)) * 4).quantize(Decimal(1), rounding=ROUND_HALF_UP) / 4
    return max(Decimal(0), min(points, maximum)).quantize(Decimal("0.01"))


def exists(db: Session) -> bool:
    return db.scalar(select(User.id).where(User.email.like(f"%@{TEACHER_DOMAIN}")).limit(1)) is not None


def remove(db: Session) -> int:
    """Xoá đúng những gì bộ dữ liệu mẫu đã tạo, nhận ra bằng tên miền email."""
    domains = (TEACHER_DOMAIN, STUDENT_DOMAIN, outside.DOMAIN)
    demo_users = select(User.id).where(or_(*(User.email.like(f"%@{domain}") for domain in domains)))
    classes = select(Classroom.id).where(Classroom.teacher_id.in_(demo_users))
    db.execute(delete(Assignment).where(Assignment.class_id.in_(classes)))
    db.execute(delete(Exam).where(Exam.teacher_id.in_(demo_users)))
    db.execute(delete(Question).where(Question.teacher_id.in_(demo_users)))
    db.execute(delete(Classroom).where(Classroom.teacher_id.in_(demo_users)))
    db.execute(delete(Course).where(Course.teacher_id.in_(demo_users)))
    db.execute(delete(AuditLog).where(AuditLog.actor_id.in_(demo_users)))
    removed = db.execute(delete(User).where(User.id.in_(demo_users))).rowcount
    db.commit()
    return removed


class Builder:
    def __init__(self, db: Session, seed: int, password: str, scale: float = 1.0) -> None:
        self.db = db
        self.seed = seed
        self.rng = Random(seed)
        self.practice_rng = Random(f"on-tap|{seed}")
        self.practice_only = 0
        self.scale = scale
        self.now = datetime.now(timezone.utc).replace(microsecond=0)
        self.password_hash = hash_password(password)
        self.made = Made()
        self.items: dict[int, behavior.ItemModel] = {}
        self.essays: dict[int, tuple] = {}
        self.people: dict[int, behavior.Person] = {}
        self.names: dict[int, str] = {}
        self.audit: list[dict] = []

    # ---------- Giờ giấc ----------

    def at(self, day: int, hour: int, minute: int = 0) -> datetime:
        """Giờ Việt Nam của một ngày so với hôm nay, tránh Chủ nhật."""
        local = (self.now.astimezone(VIETNAM) + timedelta(days=day)).replace(hour=hour, minute=minute, second=0)
        if local.weekday() == 6:
            local += timedelta(days=1 if day >= 0 else -1)
        return local.astimezone(timezone.utc)

    # ---------- Người dùng ----------

    def add_people(self) -> None:
        start = self.at(-110, 8)
        self.teachers: dict[str, User] = {}
        rows = []
        for index, (name, codes) in enumerate(people.TEACHERS, start=1):
            slug = "".join(name.translate(ASCII).lower().split()[-2:])
            user = User(full_name=name, email=f"{slug}@{TEACHER_DOMAIN}", password_hash=self.password_hash, role="teacher", created_at=start)
            rows.append(user)
            for code in codes:
                self.teachers[code] = user
        self.cohorts: dict[int, list[User]] = {}
        used: set[str] = set()
        for cohort, size in people.COHORT_SIZE.items():
            group = []
            for number in range(1, max(12, int(size * self.scale)) + 1):
                name = people.full_name(self.rng)
                while name in used and self.rng.random() < 0.8:  # trùng tên vẫn có, nhưng hiếm như ngoài đời
                    name = people.full_name(self.rng)
                used.add(name)
                code = f"SV{cohort}{number:05d}"
                group.append(
                    User(
                        full_name=name,
                        email=f"{code.lower()}@{STUDENT_DOMAIN}",
                        password_hash=self.password_hash,
                        role="student",
                        student_code=code,
                        created_at=start + timedelta(minutes=self.rng.randint(0, 60 * 24 * 9)),
                    )
                )
            self.cohorts[cohort] = group
            rows.extend(group)
        self.db.add_all(rows)
        self.db.flush()
        for group in self.cohorts.values():
            for user in group:
                self.people[user.id] = behavior.make_person(self.rng)
                self.names[user.id] = user.full_name
        self.made.logins = [(user.full_name, user.email) for user in rows[: len(people.TEACHERS)]]

    # ---------- Học phần, câu hỏi, tài liệu ----------

    def add_course(self, code: str) -> None:
        name, _, chapters, singles, multiples, essays = BANKS[code]
        teacher = self.teachers[code]
        created = self.at(-108, 9)
        course = Course(teacher_id=teacher.id, name=name, code=code, created_at=created)
        self.db.add(course)
        self.db.flush()
        self.courses[code] = course
        entries = [("single", *q) for q in [*singles, *generate(code, self.rng, 10)]] + [("multiple", *q) for q in multiples]
        self.rng.shuffle(entries)
        bank = []
        for order, entry in enumerate(entries):
            kind, chapter, difficulty, content = entry[:4]
            if kind == "single":
                options, why = [(text, index == 0) for index, text in enumerate(entry[4])], entry[5]
            else:
                options, why = [(t, True) for t in entry[4]] + [(t, False) for t in entry[5]], entry[6]
            self.rng.shuffle(options)
            question = Question(
                course_id=course.id,
                teacher_id=teacher.id,
                kind=kind,
                chapter=chapters[chapter],
                difficulty=difficulty,
                content=content,
                explanation=why,
                created_at=created + timedelta(minutes=order * 7),
                updated_at=created + timedelta(minutes=order * 7),
                choices=[Choice(position=i, content=text, is_correct=ok) for i, (text, ok) in enumerate(options)],
            )
            bank.append((question, chapter))
        for chapter, difficulty, content, answer, components in essays:
            question = Question(
                course_id=course.id,
                teacher_id=teacher.id,
                kind="essay",
                chapter=chapters[chapter],
                difficulty=difficulty,
                content=content,
                explanation=answer,
                rubric=" ".join(f"{part[0]}: {part[1]}/{sum(p[1] for p in components)} số điểm." for part in components),
                created_at=created,
                updated_at=created,
            )
            bank.append((question, chapter))
        self.db.add_all([question for question, _ in bank])
        self.db.flush()
        for question, _ in bank:
            if question.kind == "essay":
                self.essays[question.id] = next(e[4] for e in essays if e[2] == question.content)
            else:
                wrong = sum(not choice.is_correct for choice in question.choices)
                self.items[question.id] = behavior.make_item(self.rng, question.kind, question.difficulty, wrong, len(question.content))
        self.banks[code] = bank
        self.add_document(course, chapters, singles, multiples, essays)

    def add_document(self, course: Course, chapters, singles, multiples, essays) -> None:
        """Bài giảng tóm tắt ghép từ lời giải và đáp án của chính ngân hàng câu hỏi, để AI có tài liệu tham khảo khi chấm."""
        for index, chapter in enumerate(chapters):
            lines = [chapter]
            lines += [f"{q[2]} {q[3][0]}. {q[4]}" for q in singles if q[0] == index]
            lines += [f"{q[2]} {'; '.join(q[3])}. {q[5]}" for q in multiples if q[0] == index]
            lines += [f"{e[2]}\n" + " ".join(part[2] for part in e[4]) for e in essays if e[0] == index]
            text = "\n\n".join(lines)
            document = CourseDocument(
                course_id=course.id,
                filename=f"{chapter.translate(ASCII).replace('. ', ' - ')}.txt",
                char_count=len(text),
                created_at=course.created_at + timedelta(days=index * 7),
            )
            document.chunks = [DocumentChunk(course_id=course.id, position=i, content=c) for i, c in enumerate(chunk_text(text))]
            self.db.add(document)
        self.db.flush()

    # ---------- Đề và lớp ----------

    def add_exams(self, code: str) -> None:
        bank, course = self.banks[code], self.courses[code]
        used: set[int] = set()
        for plan in PLANS:
            low, high = plan.chapters

            def take(kinds, count):
                pool = [q for q, chapter in bank if q.kind in kinds and low <= chapter <= high]
                if len(pool) < count:
                    pool = [q for q, _ in bank if q.kind in kinds]
                fresh = [q for q in pool if q.id not in used]
                self.rng.shuffle(fresh)
                again = [q for q in pool if q.id in used]
                self.rng.shuffle(again)
                chosen = (fresh + again)[:count]
                used.update(q.id for q in chosen)
                return sorted(chosen, key=lambda q: (q.chapter, q.difficulty))

            choices, essays = take(("single", "multiple"), plan.choice_count), take(("essay",), plan.essay_count)
            points = Decimal(plan.choice_points)
            rest = (Decimal(10) - points * len(choices)) / plan.essay_count if plan.essay_count else Decimal(0)
            exam = Exam(
                course_id=course.id,
                teacher_id=course.teacher_id,
                title=f"{plan.title} - {course.name}",
                description="Không sử dụng tài liệu." if plan.proctoring else "Được sử dụng tài liệu giấy.",
                created_at=self.at(plan.day - 9, 20),
                updated_at=self.at(plan.day - 8, 21),
            )
            exam.items = [ExamQuestion(question_id=q.id, position=i, points=points) for i, q in enumerate(choices)]
            exam.items += [ExamQuestion(question_id=q.id, position=len(choices) + i, points=rest) for i, q in enumerate(essays)]
            self.db.add(exam)
            self.exams[code, plan.title] = exam
        self.db.flush()

    def add_classes(self) -> None:
        letters = "ABCDEFGHJKMNPQRSTUVWXYZ23456789"
        self.classes: list[tuple[Classroom, list[User]]] = []
        taken = set(self.db.scalars(select(Classroom.code)).all())
        for index, (name, code, cohort, size) in enumerate(people.CLASSES):
            join_code = "".join(self.rng.choice(letters) for _ in range(6))
            while join_code in taken:
                join_code = "".join(self.rng.choice(letters) for _ in range(6))
            taken.add(join_code)
            created = self.at(-107, 10) + timedelta(minutes=index * 11)
            classroom = Classroom(
                name=name, code=join_code, teacher_id=self.teachers[code].id, course_id=self.courses[code].id,
                term=1, school_year="2026-2027", created_at=created,
            )  # fmt: skip
            self.db.add(classroom)
            self.db.flush()
            group = self.cohorts[cohort]
            # Lớp cùng học phần cùng khoá lấy sinh viên nối tiếp nhau để không ai học hai lớp của một học phần.
            offset = self.taken_by_course[code, cohort]
            size = min(max(12, int(size * self.scale)), len(group) - offset)
            members = group[offset : offset + size]
            self.taken_by_course[code, cohort] += size
            self.db.execute(
                insert(ClassMember),
                [
                    {"class_id": classroom.id, "student_id": m.id, "joined_at": created + timedelta(minutes=self.rng.randint(5, 60 * 24 * 6))}
                    for m in members
                ],
            )
            self.classes.append((classroom, members))

    # ---------- Kho ôn tập ----------

    def add_practice(self) -> None:
        """Bốn chương đầu mở cho sinh viên ôn, thêm một số câu tính toán chỉ dùng để ôn. Câu của bài sắp thi thì cất đi,
        chỉ để sót ba câu như giảng viên quên, để thấy hệ thống nhắc và tự ẩn chúng khỏi sinh viên.

        Dùng nguồn ngẫu nhiên riêng nên phần dữ liệu có từ trước không đổi."""
        rng = self.practice_rng
        opened: dict[int, list[Question]] = {}
        for code, course in self.courses.items():
            chapters = BANKS[code][2]
            known = {question.content for question, _ in self.banks[code]}
            extra = [entry for entry in generate(code, rng, 8) if entry[2] not in known]
            rng.shuffle(extra)
            created = self.at(-34, 20)
            fresh = []
            for order, (chapter, difficulty, content, options, why) in enumerate(extra):
                shown = [(text, index == 0) for index, text in enumerate(options)]
                rng.shuffle(shown)
                moment = created + timedelta(minutes=order * 3)
                question = Question(
                    course_id=course.id, teacher_id=course.teacher_id, kind="single", chapter=chapters[chapter], difficulty=difficulty,
                    content=content, explanation=why, practice=True, created_at=moment, updated_at=moment,
                    choices=[Choice(position=i, content=text, is_correct=ok) for i, (text, ok) in enumerate(shown)],
                )  # fmt: skip
                fresh.append(question)
            self.db.add_all(fresh)
            self.practice_only += len(fresh)
            reserved = {item.question_id for plan in PLANS if plan.day > 0 for item in self.exams[code, plan.title].items}
            usable = [question for question, chapter in self.banks[code] if question.kind != "essay" and chapter < 4]
            forgotten = rng.sample([question for question in usable if question.id in reserved], 3)
            opening = [question for question in usable if question.id not in reserved or question in forgotten]
            # Mở cho ôn không phải là sửa câu hỏi, nên giữ nguyên ngày sửa.
            chosen = Question.id.in_([question.id for question in opening])
            self.db.execute(update(Question).where(chosen).values(practice=True, updated_at=Question.updated_at))
            self.db.flush()
            for question in fresh:
                self.items[question.id] = behavior.make_item(rng, "single", question.difficulty, 3, len(question.content))
            opened[course.id] = fresh + opening
            self.count("câu cho ôn", len(opened[course.id]))

        codes = {course.id: code for code, course in self.courses.items()}
        rows = []
        for classroom, members in self.classes:
            pool, code = opened[classroom.course_id], codes[classroom.course_id]
            for user in members:
                if rng.random() < 0.42:  # không phải ai cũng tự ôn
                    continue
                theta = self.people[user.id].theta(code, rng)
                for question in rng.sample(pool, min(len(pool), max(3, int(rng.gauss(18, 9))))):
                    first = behavior.knows(rng, self.items[question.id], theta)
                    again = rng.choice([0, 0, 1]) if first else rng.choice([0, 1, 1, 2])
                    later = [rng.random() < 0.82 for _ in range(again)]
                    rows.append(
                        {
                            "student_id": user.id, "question_id": question.id, "seen": 1 + again, "right": int(first) + sum(later),
                            "first_right": first, "last_right": later[-1] if later else first,
                            "last_at": self.now - timedelta(minutes=rng.uniform(5, 60 * 24 * 30)),
                        }  # fmt: skip
                    )
        self.db.execute(insert(PracticeRecord), rows)
        self.count("lượt ôn", sum(row["seen"] for row in rows))

    # ---------- Làm bài ----------

    def schedule(self, plan: Plan, slot: int) -> tuple[datetime, datetime]:
        if plan.title == "Ôn tập cuối kỳ":
            return self.now - timedelta(hours=30 + slot), self.now + timedelta(hours=50 + slot * 7)
        opens = self.at(plan.day + slot // 3, [7, 9, 13, 15][slot % 4], [0, 30, 0, 15][slot % 4])
        return opens, opens + timedelta(minutes=plan.minutes + 10)

    def add_assignments(self) -> None:
        for slot, (classroom, members) in enumerate(self.classes):
            code = next(code for code, course in self.courses.items() if course.id == classroom.course_id)
            for plan in PLANS:
                opens, closes = self.schedule(plan, slot)
                exam = self.exams[code, plan.title]
                assignment = Assignment(
                    exam_id=exam.id, class_id=classroom.id, title=plan.title, opens_at=opens, closes_at=closes,
                    duration_minutes=plan.minutes, show_result=plan.show_result, proctoring=plan.proctoring, open_book=not plan.proctoring,
                    allow_review=plan.allow_review, created_at=opens - timedelta(days=5),
                )  # fmt: skip
                self.db.add(assignment)
                self.db.flush()
                self.count("bài giao")
                if opens < self.now:
                    self.run_exam(plan, assignment, exam, code, members, slot)

    def count(self, key: str, amount: int = 1) -> None:
        self.made.counts[key] = self.made.counts.get(key, 0) + amount

    def pick(self, question: Question, item: behavior.ItemModel, correct: bool) -> list[int]:
        right = sorted(choice.id for choice in question.choices if choice.is_correct)
        if correct:
            return right
        wrong = [choice.id for choice in question.choices if not choice.is_correct]
        if question.kind == "single":
            return self.rng.choices(wrong, item.weights)
        picked = set(right)
        if self.rng.random() < 0.6 and len(picked) > 1:
            picked.discard(self.rng.choice(right))
        else:
            picked.add(self.rng.choice(wrong))
        return sorted(picked)

    def run_exam(self, plan: Plan, assignment: Assignment, exam: Exam, code: str, members: list[User], slot: int) -> None:
        rng = self.rng
        items = {item.question_id: item for item in exam.items}
        questions = {q.id: q for q, _ in self.banks[code] if q.id in items}
        # Vài sinh viên tra cứu ở cửa sổ khác, vài cặp chép bài nhau. Nhãn được ghi riêng để đánh giá thuật toán phát hiện.
        present = [user for user in members if rng.random() >= plan.absent]
        roles: dict[int, tuple[str, int | None]] = {}
        if plan.proctoring and len(present) > 10:
            suspects = rng.sample(present, max(2, round(len(present) * 0.07)))
            split = max(1, len(suspects) // 2)
            for user in suspects[:split]:
                roles[user.id] = ("tra_cuu", None)
            for user in suspects[split:]:
                partner = rng.choice([other for other in present if other.id not in roles and other.id != user.id])
                roles[user.id] = ("chep_bai", partner.id)
        order = sorted(present, key=lambda user: roles.get(user.id, ("", None))[0] == "chep_bai")
        done: dict[int, tuple[datetime, dict[int, list[int]]]] = {}
        rows: list[tuple[Attempt, list[dict], list[dict]]] = []
        for user in order:
            role, partner = roles.get(user.id, ("", None))
            source = done.get(partner) if partner else None
            rows.append(self.simulate(plan, assignment, items, questions, code, user, role, source, done, slot))
        self.db.add_all([attempt for attempt, _, _ in rows])
        self.db.flush()
        answer_rows, event_rows = [], []
        for attempt, answers, events in rows:
            answer_rows += [{"attempt_id": attempt.id, **answer} for answer in answers]
            event_rows += [{"attempt_id": attempt.id, **event} for event in events]
            role, partner = roles.get(attempt.student_id, ("", None))
            if role:
                self.made.behavior_labels.append(
                    {"attempt_id": attempt.id, "assignment_id": assignment.id, "student_id": attempt.student_id, "loai": role, "chep_tu": partner}
                )
        levels = [row.pop("_levels") for row in answer_rows]
        self.db.execute(insert(Answer), answer_rows)
        if event_rows:
            self.db.execute(insert(ProctorEvent), event_rows)
        for row, level in zip(answer_rows, levels):
            if level is not None:
                question = questions[row["question_id"]]
                self.made.essay_labels.append(
                    {
                        "cau_hoi": question.content, "barem": question.rubric, "dap_an": question.explanation, "bai_lam": row["text"],
                        "muc_tung_y": level, "ty_le_diem": round(behavior.essay_share(self.essays[question.id], level), 3),
                    }  # fmt: skip
                )
        self.count("bài làm", len(rows))
        self.count("câu trả lời", len(answer_rows))
        self.count("sự kiện giám sát", len(event_rows))
        self.record_responses(assignment.id, items, rows)
        if assignment.closes_at < self.now:
            self.add_appeals(assignment, items, questions, code, rows)

    def simulate(self, plan, assignment, items, questions, code, user, role, source, done, slot):
        rng, person = self.rng, self.people[user.id]
        theta = person.theta(code, rng) + rng.gauss(0, 0.25)
        window = (min(assignment.closes_at, self.now) - assignment.opens_at).total_seconds()
        if plan.title == "Ôn tập cuối kỳ":
            delay = rng.uniform(0, max(60, window - 60))
        else:
            delay = min(rng.expovariate(1 / (60 + 200 * person.punctual**3)) + rng.uniform(5, 40), window * 0.6)
        started = assignment.opens_at + timedelta(seconds=delay)
        if source is not None:
            started = max(started, source[0] + timedelta(seconds=rng.uniform(20, 120)))
        deadline = min(started + timedelta(minutes=plan.minutes), assignment.closes_at)
        order = list(items)
        rng.shuffle(order)
        shuffled = {}
        for question_id in items:
            ids = [choice.id for choice in questions[question_id].choices]
            rng.shuffle(ids)
            shuffled[str(question_id)] = ids

        clock, limit = started, min(deadline, self.now)
        answers: list[dict] = []
        events: list[dict] = []
        mine: dict[int, list[int]] = {}
        finished = True

        def event(kind: str, when: datetime, detail: str = "") -> None:
            if when < limit:
                events.append({"kind": kind, "detail": detail, "at": when})

        for question_id in order:
            question = questions[question_id]
            maximum = items[question_id].points
            row = {
                "question_id": question_id, "choice_ids": [], "text": "", "saved_at": started, "points": Decimal(0),
                "grade_status": "auto", "feedback": "", "_levels": None,
            }  # fmt: skip
            if question.kind == "essay":
                spent = rng.gauss(400, 110) * person.speed
            else:
                spent = self.items[question_id].seconds * person.speed * math.exp(rng.gauss(0, 0.45))
            clock += timedelta(seconds=max(6, spent))
            if clock >= limit:
                finished = False
                if question.kind == "essay":
                    row.update(grade_status="reviewed", feedback="Không có bài làm.", _levels=["missing"] * len(self.essays[question_id]))
                answers.append(row)
                clock = limit
                continue
            row["saved_at"] = clock
            if question.kind == "essay":
                components = self.essays[question_id]
                levels = behavior.essay_levels(rng, theta, question.difficulty, len(components))
                text = behavior.write_essay(rng, person, components, levels)
                if not text.strip():
                    levels = ["missing"] * len(components)
                row["text"], row["_levels"] = text, levels
                earned = float(maximum) * behavior.essay_share(components, levels) + rng.choice([0, 0, 0, 0.25, -0.25])
                row["points"] = quarter(earned, maximum) if text.strip() else Decimal(0)
                row["feedback"] = behavior.essay_feedback(components, levels) if text.strip() else "Không có bài làm."
                row["grade_status"] = "reviewed"
                # Lượt gần đây nhất vẫn còn một phần tự luận chưa chấm, như công việc thật của giảng viên.
                if plan.day > -20 and text.strip() and rng.random() < (0.15, 0.55, 0.9)[slot % 3]:
                    row.update(points=None, feedback="", grade_status="needs_review")
            else:
                item = self.items[question_id]
                correct = behavior.knows(rng, item, theta)
                if role == "tra_cuu" and not correct and rng.random() < 0.6:
                    away = rng.randint(8, 45)
                    event("tab_hidden", clock - timedelta(seconds=2), f"Rời trang {away} giây")
                    clock += timedelta(seconds=away)
                    row["saved_at"] = min(clock, limit)
                    correct = rng.random() < 0.85
                chosen = self.pick(question, item, correct)
                if source is not None and question_id in source[1] and rng.random() < 0.85:
                    chosen = source[1][question_id]
                elif not correct and rng.random() < 0.02:
                    chosen = []
                row["choice_ids"] = chosen
                mine[question_id] = chosen
                right = {choice.id for choice in question.choices if choice.is_correct}
                row["points"] = maximum if set(chosen) == right else Decimal(0)
            answers.append(row)

        if plan.proctoring:
            self.normal_events(event, started, (clock - started).total_seconds())
        submitted = None
        automatic = False
        if finished:
            submitted = min(clock + timedelta(seconds=rng.uniform(8, 150) * person.speed), deadline)
            if submitted > self.now:
                submitted = None
        elif deadline <= self.now:
            submitted, automatic = deadline, True
        done[user.id] = (started, mine)
        if submitted is None:
            # Đang làm dở: chưa chấm, chỉ giữ các câu đã lưu.
            answers = [
                {**row, "points": None, "feedback": "", "grade_status": "auto"}
                for row in answers
                if row["choice_ids"] or row["text"].strip()
            ]
        scored = submitted
        if submitted and any(row["text"].strip() for row in answers):
            waiting = any(row["grade_status"] == "needs_review" for row in answers)
            scored = None if waiting else min(submitted + timedelta(hours=rng.uniform(3, 48)), self.now)
        attempt = Attempt(
            assignment_id=assignment.id, student_id=user.id, started_at=started, deadline_at=deadline, submitted_at=submitted,
            auto_submitted=automatic, question_order=order, choice_order=shuffled,
            score=sum((row["points"] for row in answers if row["points"] is not None), Decimal(0)) if submitted else None,
            # Câu tự luận được chấm trong khoảng hai ngày sau khi nộp; trắc nghiệm có điểm ngay.
            scored_at=scored,
        )  # fmt: skip
        return attempt, answers, sorted(events, key=lambda item: item["at"])

    def normal_events(self, event, started: datetime, seconds: float) -> None:
        """Cảnh báo vô tình ở sinh viên làm bài bình thường. Chưa tìm được số liệu công bố nên đây là giả định, ghi rõ trong tài liệu."""
        rng = self.rng

        def moment() -> datetime:
            return started + timedelta(seconds=rng.uniform(20, max(40, seconds)))

        if rng.random() < 0.16:
            for _ in range(rng.choice([1, 1, 1, 2, 3])):
                event("tab_hidden", moment(), f"Rời trang {rng.randint(1, 7)} giây")
        if rng.random() < 0.09:
            for _ in range(rng.choice([1, 1, 2])):
                event("no_face", moment(), "Không thấy khuôn mặt khoảng 5 giây")
        if rng.random() < 0.06:
            event("fullscreen_exit", moment())
        if rng.random() < 0.02:
            event("multi_face", moment(), "Thấy 2 khuôn mặt")
        if rng.random() < 0.015:
            event("camera_off", moment())
        if rng.random() < 0.01:
            event("new_device", moment())

    def record_responses(self, assignment_id: int, items, rows) -> None:
        """Giữ lại tỉ lệ điểm từng câu trắc nghiệm để đo độ khó, độ phân biệt của dữ liệu vừa sinh."""
        for attempt, answers, _ in rows:
            if attempt.submitted_at is None:
                continue
            marks = {
                row["question_id"]: float(row["points"] / items[row["question_id"]].points)
                for row in answers
                if row["question_id"] in self.items
            }
            self.made.responses[assignment_id].append((sum(marks.values()), marks))

    # ---------- Phúc khảo ----------

    REASONS_CHOICE = [
        "Phương án em chọn cũng đúng theo giáo trình, nhờ thầy cô xem lại giúp em.",
        "Câu hỏi có thể hiểu theo hai cách, em chọn theo cách hiểu thứ hai.",
        "Em nghĩ đáp án của câu này chưa đúng, em đã thử tính lại ba lần.",
    ]
    REASONS_ESSAY = [
        "Em có nêu ý này trong bài nhưng chưa được tính điểm, nhờ thầy cô xem lại.",
        "Theo barem em đã trình bày đủ các ý, mong thầy cô chấm lại phần ví dụ.",
        "Em viết gộp hai ý vào một đoạn nên có thể bị sót, nhờ thầy cô kiểm tra giúp em.",
    ]
    REPLIES = {
        True: ["Đã xem lại, em có nêu ý này. Cộng thêm điểm cho em.", "Đồng ý với em, cách hiểu này chấp nhận được. Đã điều chỉnh điểm."],
        False: ["Đã đối chiếu với barem, bài của em chưa nêu được ý chính nên giữ nguyên điểm.", "Đáp án đúng như lời giải. Em xem lại phần giải thích bên dưới câu hỏi nhé."],
    }

    def add_appeals(self, assignment: Assignment, items, questions, code: str, rows) -> None:
        rng = self.rng
        for attempt, answers, _ in rows:
            if attempt.submitted_at is None or rng.random() >= 0.025:
                continue
            lost = [
                row for row in answers
                if row["points"] is not None and row["points"] < items[row["question_id"]].points and (row["choice_ids"] or row["text"].strip())
            ]  # fmt: skip
            if not lost:
                continue
            row = rng.choice(lost)
            question, maximum = questions[row["question_id"]], items[row["question_id"]].points
            essay = question.kind == "essay"
            created = min(max(assignment.closes_at, attempt.submitted_at) + timedelta(hours=rng.uniform(2, 60)), self.now - timedelta(minutes=5))
            appeal = Appeal(
                attempt_id=attempt.id, question_id=question.id, status="open", old_points=row["points"], created_at=created,
                reason=rng.choice(self.REASONS_ESSAY if essay else self.REASONS_CHOICE),
            )  # fmt: skip
            answered_at = created + timedelta(hours=rng.uniform(3, 70))
            if answered_at < self.now - timedelta(days=3):
                raised = rng.random() < (0.45 if essay else 0.12)
                new = min(row["points"] + Decimal("0.5"), maximum) if essay else maximum
                appeal.status, appeal.resolved_at = "resolved", answered_at
                appeal.new_points = new if raised else row["points"]
                appeal.reply = rng.choice(self.REPLIES[raised])
                if raised:
                    answer = self.db.get(Answer, (attempt.id, question.id))
                    answer.points, answer.grade_status = new, "reviewed"
                    attempt.score += new - row["points"]
                self.audit.append(
                    {
                        "at": answered_at, "actor_id": self.teachers[code].id, "action": "appeal_resolved", "entity": "attempt", "entity_id": attempt.id,
                        "detail": {"position": list(items).index(question.id) + 1, "old": str(row["points"]), "new": str(appeal.new_points)}, "ip": "",
                    }  # fmt: skip
                )
            self.db.add(appeal)
            self.count("yêu cầu phúc khảo")

    # ---------- Chạy ----------

    def run(self) -> Made:
        self.courses: dict[str, Course] = {}
        self.banks: dict[str, list[tuple[Question, int]]] = {}
        self.exams: dict[tuple[str, str], Exam] = {}
        self.taken_by_course: dict[tuple[str, int], int] = defaultdict(int)
        self.add_people()
        for code in BANKS:
            self.add_course(code)
            self.add_exams(code)
        self.add_classes()
        self.add_assignments()
        self.add_practice()
        add_written(self)
        if self.audit:
            self.db.execute(insert(AuditLog), self.audit)
        extra = outside.add_outside(self.db, self.now, self.password_hash, self.seed)
        self.db.commit()
        self.made.counts = {
            "giảng viên": len(people.TEACHERS),
            "sinh viên": sum(len(group) for group in self.cohorts.values()),
            "học phần": len(self.courses),
            "câu hỏi": sum(len(bank) for bank in self.banks.values()) + self.practice_only,
            "đề thi": len(self.exams),
            "lớp học phần": len(self.classes),
            **self.made.counts,
            **extra,
        }
        return self.made


def correlation(xs: list[float], ys: list[float]) -> float | None:
    mx, my = sum(xs) / len(xs), sum(ys) / len(ys)
    sx, sy = sum((x - mx) ** 2 for x in xs), sum((y - my) ** 2 for y in ys)
    if sx == 0 or sy == 0:
        return None
    return sum((x - mx) * (y - my) for x, y in zip(xs, ys)) / math.sqrt(sx * sy)


def realism(made: Made) -> dict[str, float]:
    """Đo lại dữ liệu đã sinh bằng đúng các chỉ số của nghiên cứu dùng để hiệu chỉnh."""
    eases, item_rest, means = [], [], []
    for people_rows in made.responses.values():
        if len(people_rows) < 15:
            continue
        ids = list(people_rows[0][1])
        means.append(100 * sum(total for total, _ in people_rows) / (len(people_rows) * len(ids)))
        for question_id in ids:
            xs = [marks.get(question_id, 0.0) for _, marks in people_rows]
            eases.append(sum(xs) / len(xs))
            r = correlation(xs, [total - x for (total, _), x in zip(people_rows, xs)])
            if r is not None:
                item_rest.append(r)

    def mean(values):
        return sum(values) / len(values)

    def sd(values):
        m = mean(values)
        return math.sqrt(sum((v - m) ** 2 for v in values) / (len(values) - 1))

    return {
        "ease_mean": mean(eases), "ease_sd": sd(eases), "item_rest_mean": mean(item_rest), "item_rest_sd": sd(item_rest),
        "negative_share": sum(r < 0 for r in item_rest) / len(item_rest), "score_mean": mean(means),
    }  # fmt: skip


def write_labels(made: Made, folder: Path) -> None:
    folder.mkdir(parents=True, exist_ok=True)
    for name, rows in (("hanh-vi.jsonl", made.behavior_labels), ("tu-luan.jsonl", made.essay_labels)):
        with (folder / name).open("w", encoding="utf-8") as file:
            for row in rows:
                file.write(json.dumps(row, ensure_ascii=False) + "\n")
