"""Phân tích đề sau khi thi, theo cách làm quen thuộc của khảo thí.

- Độ khó (ease): điểm trung bình của câu chia cho điểm tối đa. Càng gần 1 thì câu càng dễ.
- Độ phân biệt: tỉ lệ điểm của 27% sinh viên điểm cao nhất trừ 27% điểm thấp nhất.
  Câu tốt giúp tách hai nhóm này; giá trị âm thường là dấu hiệu đáp án sai.
- Độ tin cậy: hệ số Cronbach alpha của toàn đề.
"""

from decimal import Decimal
from statistics import fmean, median, pvariance, stdev

from sqlalchemy import select
from sqlalchemy.orm import Session

from app.grading import REVIEWED, expire_if_needed, pending_count, score10, total_points
from app.models import Answer, Assignment, Attempt, ExamQuestion
from app.schemas import AssignmentStats, ChapterStat, ChoiceStat, QuestionFlag, QuestionStat
from app.timeutil import aware

PASS_MARK = 4.0  # điểm D, mức đạt học phần theo thang 10
MIN_FOR_FLAGS = 5
MIN_FOR_DISCRIMINATION = 10
GROUP_SHARE = 0.27

FLAG_TEXT = {
    "negative": "Sinh viên điểm cao làm câu này kém hơn sinh viên điểm thấp. Nên kiểm tra lại đáp án và cách diễn đạt.",
    "distractor": "Có phương án sai được chọn nhiều hơn đáp án đúng.",
    "hard": "Phần lớn sinh viên không làm được câu này.",
    "easy": "Gần như cả lớp làm đúng.",
    "weak": "Câu hỏi ít phân biệt được sinh viên nắm bài và chưa nắm bài.",
}


def share(answer: Answer | None, item: ExamQuestion) -> float | None:
    """Phần điểm đạt được của câu, từ 0 đến 1. Câu chưa chấm xong trả về None."""
    if answer is None or answer.points is None or answer.grade_status not in REVIEWED or not item.points:
        return None
    return float(answer.points / item.points)


def is_blank(answer: Answer | None) -> bool:
    return answer is None or not (answer.choice_ids or (answer.text or "").strip())


def discrimination(ranked: list[dict[int, Answer]], item: ExamQuestion) -> float | None:
    """`ranked` là các bài đã chấm xong, xếp từ điểm cao xuống thấp."""
    if len(ranked) < MIN_FOR_DISCRIMINATION:
        return None
    size = max(1, round(len(ranked) * GROUP_SHARE))
    top = [share(answers.get(item.question_id), item) or 0.0 for answers in ranked[:size]]
    bottom = [share(answers.get(item.question_id), item) or 0.0 for answers in ranked[-size:]]
    return round(fmean(top) - fmean(bottom), 2)


def reliability(ranked: list[dict[int, Answer]], items: list[ExamQuestion]) -> float | None:
    if len(ranked) < MIN_FOR_DISCRIMINATION or len(items) < 2:
        return None

    def earned(answers: dict[int, Answer], item: ExamQuestion) -> float:
        answer = answers.get(item.question_id)
        return float(answer.points) if answer is not None and answer.points is not None else 0.0

    rows = [[earned(answers, item) for item in items] for answers in ranked]
    total_variance = pvariance([sum(row) for row in rows])
    if total_variance == 0:
        return None
    item_variance = sum(pvariance(column) for column in zip(*rows))
    count = len(items)
    return round(count / (count - 1) * (1 - item_variance / total_variance), 2)


def flags_of(ease: float | None, power: float | None, answered: int, choices: list[ChoiceStat], kind: str) -> list[QuestionFlag]:
    if ease is None or answered < MIN_FOR_FLAGS:
        return []
    codes = []
    if power is not None and power < 0:
        codes.append("negative")
    if kind == "single":
        correct = max((choice.count for choice in choices if choice.is_correct), default=0)
        if any(choice.count > correct for choice in choices if not choice.is_correct):
            codes.append("distractor")
    if ease < 0.3:
        codes.append("hard")
    elif ease > 0.9:
        codes.append("easy")
    elif power is not None and 0 <= power < 0.2:
        codes.append("weak")
    return [QuestionFlag(code=code, text=FLAG_TEXT[code]) for code in codes]


def assignment_stats(db: Session, assignment: Assignment) -> AssignmentStats:
    attempts = db.scalars(select(Attempt).where(Attempt.assignment_id == assignment.id)).all()
    for attempt in attempts:
        expire_if_needed(db, attempt)
    submitted = [attempt for attempt in attempts if attempt.submitted_at is not None]
    scored = sorted(
        (attempt for attempt in submitted if pending_count(attempt) == 0 and attempt.score is not None),
        key=lambda attempt: (-(attempt.score or Decimal(0)), attempt.id),
    )
    items = assignment.exam.items
    total = total_points(assignment)
    scores = [float(score10(attempt.score, total) or 0) for attempt in scored]
    by_attempt = {attempt.id: {answer.question_id: answer for answer in attempt.answers} for attempt in submitted}
    ranked = [by_attempt[attempt.id] for attempt in scored]

    questions = []
    chapters: dict[str, list[float]] = {}
    for position, item in enumerate(items, start=1):
        answers = [by_attempt[attempt.id].get(item.question_id) for attempt in submitted]
        shares = [value for value in (share(answer, item) for answer in answers) if value is not None]
        ease = round(fmean(shares), 4) if shares else None
        power = discrimination(ranked, item)
        choices = [
            ChoiceStat(
                id=choice.id,
                content=choice.content,
                is_correct=choice.is_correct,
                count=sum(answer is not None and choice.id in (answer.choice_ids or []) for answer in answers),
            )
            for choice in item.question.choices
        ]
        if ease is not None:
            chapters.setdefault(item.question.chapter or "Chưa phân chương", []).append(ease)
        questions.append(
            QuestionStat(
                question_id=item.question_id,
                position=position,
                kind=item.question.kind,
                chapter=item.question.chapter,
                difficulty=item.question.difficulty,
                content=item.question.content,
                images=item.question.images,
                points=item.points,
                answered=len(shares),
                blank=sum(is_blank(answer) for answer in answers),
                ease=ease,
                discrimination=power,
                choices=choices,
                flags=flags_of(ease, power, len(shares), choices, item.question.kind),
            )
        )

    histogram = [0] * 10
    for score in scores:
        histogram[min(int(score), 9)] += 1
    minutes = [
        (aware(attempt.submitted_at) - aware(attempt.started_at)).total_seconds() / 60 for attempt in submitted
    ]
    return AssignmentStats(
        submitted=len(submitted),
        scored=len(scored),
        min_for_discrimination=MIN_FOR_DISCRIMINATION,
        mean=round(fmean(scores), 2) if scores else None,
        median=round(median(scores), 2) if scores else None,
        deviation=round(stdev(scores), 2) if len(scores) > 1 else None,
        lowest=min(scores) if scores else None,
        highest=max(scores) if scores else None,
        pass_mark=PASS_MARK,
        pass_count=sum(score >= PASS_MARK for score in scores),
        reliability=reliability(ranked, items),
        average_minutes=round(fmean(minutes), 1) if minutes else None,
        histogram=histogram,
        chapters=[
            ChapterStat(chapter=name, question_count=len(values), ease=round(fmean(values), 4))
            for name, values in sorted(chapters.items())
        ],
        questions=questions,
    )
