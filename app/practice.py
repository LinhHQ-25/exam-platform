"""Kho ôn tập của học phần: câu nào được ôn, chọn câu cho một lượt ôn và ghi lại kết quả.

Kho ôn tập và đề thi lấy câu từ cùng một ngân hàng, nên câu đang nằm trong một bài chưa thi xong luôn bị ẩn
khỏi kho, kể cả khi giảng viên quên đóng. Bài thi xong thì câu tự hiện lại.
"""

import random
from collections.abc import Sequence
from datetime import datetime

from sqlalchemy import Row, and_, func, or_, select
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session

from app.models import Assignment, Attempt, ClassMember, Classroom, Course, ExamQuestion, PracticeRecord, Question, User
from app.schemas import PoolChapter, PoolMiss, PracticeChapter, PracticeCourse, PracticePool
from app.timeutil import now

MISSED_SHOWN = 5
MISSED_FROM = 5  # ít người làm hơn mức này thì tỉ lệ đúng chưa nói lên điều gì


def in_unfinished_exam():
    """Câu nằm trong một bài sắp thi, đang thi, hoặc đã đóng mà còn người chưa nộp."""
    working = select(Attempt.id).where(Attempt.assignment_id == Assignment.id, Attempt.submitted_at.is_(None)).exists()
    return (
        select(ExamQuestion.question_id)
        .join(Assignment, Assignment.exam_id == ExamQuestion.exam_id)
        .where(ExamQuestion.question_id == Question.id, or_(Assignment.closes_at > now(), working))
        .exists()
    )


def practicable():
    """Loại câu đưa vào kho được: tự luận không tự chấm được nên không ôn kiểu này."""
    return and_(Question.archived.is_(False), Question.kind != "essay")


def available():
    return and_(Question.practice.is_(True), practicable(), ~in_unfinished_exam())


def enrolled(student: User):
    """Học phần của những lớp sinh viên đang học, không tính lớp đã lưu trữ."""
    return (
        select(Classroom.course_id)
        .join(ClassMember, ClassMember.class_id == Classroom.id)
        .where(ClassMember.student_id == student.id, Classroom.course_id.is_not(None), Classroom.archived_at.is_(None))
    )


def may_practice(db: Session, student: User, course_id: int) -> bool:
    return db.scalar(enrolled(student).where(Classroom.course_id == course_id).limit(1)) is not None


def mine(student: User):
    return and_(PracticeRecord.question_id == Question.id, PracticeRecord.student_id == student.id)


def courses_for(db: Session, student: User, course_id: int | None = None) -> list[PracticeCourse]:
    """Các học phần có câu để ôn, kèm số câu đã ôn và số câu còn làm sai theo từng chương."""
    wanted = [Course.id.in_(enrolled(student)), *([Course.id == course_id] if course_id else [])]
    rows = db.execute(
        select(
            Course.id,
            Course.name,
            Course.code,
            Question.chapter,
            func.count(),
            func.count(PracticeRecord.question_id),
            func.count().filter(PracticeRecord.last_right.is_(False)),
        )
        .join(Question, Question.course_id == Course.id)
        .outerjoin(PracticeRecord, mine(student))
        .where(*wanted, available())
        .group_by(Course.id, Course.name, Course.code, Question.chapter)
        .order_by(Course.name, Course.id, Question.chapter)
    )
    found: dict[int, PracticeCourse] = {}
    for key, name, code, chapter, total, done, wrong in rows:
        course = found.setdefault(key, PracticeCourse(course_id=key, name=name, code=code, total=0, done=0, wrong=0, chapters=[]))
        course.chapters.append(PracticeChapter(chapter=chapter, total=total, done=done, wrong=wrong))
        course.total, course.done, course.wrong = course.total + total, course.done + done, course.wrong + wrong
    return list(found.values())


def choose(rows: Sequence[Row | tuple[int, bool | None, datetime | None]], count: int, rng: random.Random | None = None) -> list[int]:
    """Chọn câu cho một lượt ôn từ (mã câu, lần gần nhất đúng hay sai, lúc nào).

    Tối đa một phần ba là câu từng làm sai, còn lại là câu chưa ôn. Hết câu mới thì lấy thêm câu sai,
    rồi tới câu đã đúng nhưng lâu chưa gặp lại.
    """
    rng = rng or random.SystemRandom()
    fresh = [key for key, right, _ in rows if right is None]
    wrong = [key for key, right, _ in rows if right is False]
    known = [key for key, _, _ in sorted((row for row in rows if row[1]), key=lambda row: row[2])]
    rng.shuffle(fresh)
    rng.shuffle(wrong)
    share = count // 3
    picked = wrong[:share]
    for pile in (fresh, wrong[share:], known):
        picked += pile[: count - len(picked)]
    rng.shuffle(picked)
    return picked


def draw(db: Session, student: User, course_id: int, chapter: str | None, count: int, only_wrong: bool) -> list[Question]:
    conditions = [Question.course_id == course_id, available()]
    if chapter is not None:
        conditions.append(Question.chapter == chapter)
    if only_wrong:
        conditions.append(PracticeRecord.last_right.is_(False))
    rows = db.execute(
        select(Question.id, PracticeRecord.last_right, PracticeRecord.last_at)
        .outerjoin(PracticeRecord, mine(student))
        .where(*conditions)
    ).all()
    picked = choose(rows, count)
    questions = {question.id: question for question in db.scalars(select(Question).where(Question.id.in_(picked)))}
    return [questions[key] for key in picked]


def remember(db: Session, student: User, question_id: int, right: bool) -> None:
    """Ghi thêm một lần ôn. Bấm hai lần cùng lúc vẫn chỉ có một dòng cho mỗi người mỗi câu."""
    key = (student.id, question_id)
    record = db.get(PracticeRecord, key, with_for_update=True)
    if record is None:
        db.add(
            PracticeRecord(
                student_id=student.id, question_id=question_id, seen=1, right=int(right), first_right=right, last_right=right, last_at=now()
            )
        )
        try:
            db.commit()
            return
        except IntegrityError:
            db.rollback()
            record = db.get(PracticeRecord, key, with_for_update=True)
    record.seen += 1
    record.right += right
    record.last_right, record.last_at = right, now()
    db.commit()


def pool_of(db: Session, course_id: int) -> PracticePool:
    """Tình hình kho ôn tập cho giảng viên: mỗi chương mở bao nhiêu câu, ai đã ôn, câu nào hay sai."""
    opened = Question.practice.is_(True)
    chapters = db.execute(
        select(
            Question.chapter,
            func.count(),
            func.count().filter(opened),
            func.count().filter(opened, in_unfinished_exam()),
        )
        .where(Question.course_id == course_id, practicable())
        .group_by(Question.chapter)
        .order_by(Question.chapter)
    ).all()
    students, answers = db.execute(
        select(func.count(PracticeRecord.student_id.distinct()), func.coalesce(func.sum(PracticeRecord.seen), 0))
        .join(Question, Question.id == PracticeRecord.question_id)
        .where(Question.course_id == course_id)
    ).one()
    firsts = func.count().filter(PracticeRecord.first_right.is_(True))
    people = func.count()
    missed = db.execute(
        select(Question.id, Question.content, Question.chapter, people, firsts)
        .join(PracticeRecord, PracticeRecord.question_id == Question.id)
        .where(Question.course_id == course_id, Question.archived.is_(False))
        .group_by(Question.id, Question.content, Question.chapter)
        .having(people >= MISSED_FROM, firsts * 2 < people)
        .order_by(firsts * 1.0 / people, people.desc(), Question.id)
        .limit(MISSED_SHOWN)
    ).all()
    return PracticePool(
        chapters=[PoolChapter(chapter=name, total=total, open=count, hidden=hidden) for name, total, count, hidden in chapters],
        students=students,
        answers=answers,
        missed=[
            PoolMiss(question_id=key, content=content, chapter=chapter, students=count, first_right=right / count)
            for key, content, chapter, count, right in missed
        ],
    )
