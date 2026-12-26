"""Tìm dấu hiệu bất thường sau khi thi: bài giống nhau quá mức, và rời trang nhiều lần.

Kết quả chỉ là gợi ý để giảng viên xem lại, không phải kết luận gian lận. Không phép thống kê nào loại hẳn được
trường hợp trùng hợp, nên mỗi cảnh báo luôn kèm con số để giảng viên tự đối chiếu.

**Bài giống nhau.** Cùng ý tưởng với chỉ số ω (Wollack, 1997) và phép thử nhị thức tổng quát (van der Linden và
Sotaridona, 2006): giả sử hai người làm độc lập, ước lượng xác suất người này chọn đúng phương án người kia đã chọn ở
từng câu, dựa vào năng lực của người đó, độ khó của câu và mức hay bị chọn của từng phương án sai.

Mỗi câu trùng được tính trọng số theo tỉ số hợp lý giữa hai giả thiết "chép với xác suất 0,8" và "làm độc lập"
(theo bổ đề Neyman-Pearson, như Romero, Riascos và Jara, 2015). Nhờ vậy, cùng chọn một phương án sai hiếm người chọn
nặng ký hơn nhiều so với cùng làm đúng một câu dễ. Giá trị p là xác suất đuôi chính xác của tổng trọng số, rồi được
hiệu chỉnh Bonferroni theo số cặp đã so trong phòng thi.
"""

import math
import re
from collections import Counter
from collections.abc import Iterable
from dataclasses import dataclass, field
from datetime import datetime, timedelta

Answer = tuple[int, ...]  # các phương án đã chọn, đã sắp xếp; rỗng là bỏ trống

MIN_PEOPLE = 10  # số bài tối thiểu để ước lượng được mức hay chọn của từng phương án
MIN_ITEMS = 10  # số câu trắc nghiệm tối thiểu của đề
MIN_SHARED = 8  # số câu cả hai cùng trả lời
COPY_RATE = 0.8  # giả thiết đối: người chép lấy theo bài nguồn ở 80% số câu
GRID = 0.05  # bước làm tròn trọng số khi tính phân phối chính xác
SCREEN = 2.2  # lọc nhanh: bỏ qua cặp chưa lệch quá 2,2 độ lệch chuẩn
STRONG = 0.01  # xác suất cả lớp có dù chỉ một cặp báo nhầm
WATCH = 0.10
MIN_LEAVES = 3
MIN_AWAY = 30  # tổng số giây rời trang
RETURN_WINDOW = timedelta(seconds=120)
AWAY_SECONDS = re.compile(r"(\d+) giây")


@dataclass
class Sheet:
    """Phần trắc nghiệm của một bài đã nộp."""

    attempt_id: int
    answers: dict[int, Answer]  # câu hỏi -> phương án đã chọn


@dataclass
class ItemModel:
    correct: Answer
    difficulty: float = 0.0
    wrong: Counter = field(default_factory=Counter)
    option_count: int = 4


@dataclass
class PairResult:
    first: int
    second: int
    shared: int  # số câu cả hai cùng trả lời
    same: int  # số câu trùng phương án
    same_wrong: int  # trong đó cùng sai giống hệt
    expected: float  # số câu trùng kỳ vọng nếu làm độc lập
    questions: list[int]  # các câu cùng sai giống hệt
    p_value: float
    adjusted: float  # đã nhân với số cặp được so (Bonferroni)

    @property
    def level(self) -> str:
        return "strong" if self.adjusted < STRONG else "watch"


@dataclass
class LeaveResult:
    attempt_id: int
    leaves: int
    away_seconds: int
    checked: int  # số câu trả lời ngay sau khi quay lại
    right: int
    expected: float  # số câu đúng kỳ vọng theo năng lực ở các câu còn lại
    p_value: float


def logistic(x: float) -> float:
    return 1 / (1 + math.exp(-max(-30.0, min(30.0, x))))


def tail(probabilities: Iterable[float], at_least: int) -> float:
    """P(X ≥ at_least) với X là tổng các phép thử Bernoulli có xác suất khác nhau (phân phối Poisson-nhị thức)."""
    distribution = [1.0]
    for p in probabilities:
        after = [0.0] * (len(distribution) + 1)
        for count, mass in enumerate(distribution):
            after[count] += mass * (1 - p)
            after[count + 1] += mass * p
        distribution = after
    return min(1.0, math.fsum(distribution[max(0, at_least) :]))


def evidence(chance: float) -> float:
    """Trọng số của một câu trùng: log tỉ số hợp lý so với khi câu đó không trùng."""
    return math.log(COPY_RATE / chance + 1 - COPY_RATE) - math.log(1 - COPY_RATE)


def weighted_tail(chances: list[float], matched: list[bool]) -> float:
    """P(tổng trọng số ≥ giá trị quan sát được) khi hai người làm độc lập."""
    weights = [round(evidence(chance) / GRID) for chance in chances]
    observed = sum(weight for weight, hit in zip(weights, matched) if hit)
    distribution = {0: 1.0}
    for weight, chance in zip(weights, chances):
        after: dict[int, float] = {}
        for total, mass in distribution.items():
            after[total] = after.get(total, 0.0) + mass * (1 - chance)
            after[total + weight] = after.get(total + weight, 0.0) + mass * chance
        distribution = after
    return min(1.0, math.fsum(mass for total, mass in distribution.items() if total >= observed))


class ResponseModel:
    """Mô hình Rasch cho đúng/sai, cộng tần suất từng phương án sai.

    Có thể truyền bài của mọi lớp dùng chung đề: càng nhiều bài, ước lượng càng chắc.
    """

    def __init__(self, sheets: list[Sheet], keys: dict[int, Answer], option_counts: dict[int, int]) -> None:
        self.items = {q: ItemModel(key, option_count=option_counts.get(q, 4)) for q, key in keys.items()}
        self.ability: dict[int, float] = {}
        self.fit(sheets)

    def fit(self, sheets: list[Sheet], rounds: int = 25) -> None:
        marks: dict[int, dict[int, bool]] = {}
        for sheet in sheets:
            own = {}
            for question, item in self.items.items():
                answer = sheet.answers.get(question, ())
                own[question] = answer == item.correct
                if answer and answer != item.correct:
                    item.wrong[answer] += 1
            marks[sheet.attempt_id] = own
            self.ability[sheet.attempt_id] = 0.0
        # Hợp lý cực đại có phạt: kéo nhẹ về 0 để người đúng hết hoặc câu ai cũng sai không cho giá trị vô hạn.
        for _ in range(rounds):
            for question, item in self.items.items():
                gradient, weight = -item.difficulty / 4, 1 / 4
                for person, own in marks.items():
                    p = logistic(self.ability[person] - item.difficulty)
                    gradient -= own[question] - p
                    weight += p * (1 - p)
                item.difficulty += max(-1.0, min(1.0, gradient / weight))
            for person, own in marks.items():
                self.ability[person] = self.solve_ability(own, self.ability[person], steps=1)

    def solve_ability(self, marks: dict[int, bool], start: float = 0.0, steps: int = 12) -> float:
        theta = start
        for _ in range(steps):
            gradient, weight = -theta / 2, 1 / 2
            for question, right in marks.items():
                p = logistic(theta - self.items[question].difficulty)
                gradient += right - p
                weight += p * (1 - p)
            theta += max(-1.0, min(1.0, gradient / weight))
        return theta

    def right_probability(self, theta: float, question: int) -> float:
        return logistic(theta - self.items[question].difficulty)

    def wrong_share(self, question: int, answer: Answer, without: tuple[Answer, ...]) -> float:
        """Xác suất chọn đúng phương án sai này khi đã làm sai, không tính hai người đang so với nhau."""
        item = self.items[question]
        counts = item.wrong
        total = sum(counts.values())
        own = counts[answer]
        for other in without:
            if other and other != item.correct:
                total -= 1
                own -= other == answer
        options = max(item.option_count - 1, 1)
        return (own + 0.5) / (total + 0.5 * options)

    def option_probability(self, theta: float, question: int, answer: Answer, without: tuple[Answer, ...]) -> float:
        """Xác suất một người có năng lực `theta` tự mình chọn đúng phương án `answer`."""
        right = self.right_probability(theta, question)
        chance = right if answer == self.items[question].correct else (1 - right) * self.wrong_share(question, answer, without)
        return min(0.999, max(0.0001, chance))


def compare(model: ResponseModel, source: Sheet, copier: Sheet, shared: list[int]) -> tuple[float, float] | None:
    """Trả về (giá trị p, số câu trùng kỳ vọng) nếu bài `copier` giống `source` tới mức đáng tính chính xác."""
    theta = model.ability[copier.attempt_id]
    matched = [source.answers[q] == copier.answers[q] for q in shared]
    chances = [
        model.option_probability(theta, q, source.answers[q], (source.answers[q], copier.answers[q])) for q in shared
    ]
    weights = [evidence(chance) for chance in chances]
    mean = math.fsum(w * p for w, p in zip(weights, chances))
    spread = math.sqrt(math.fsum(w * w * p * (1 - p) for w, p in zip(weights, chances))) or 1.0
    observed = math.fsum(w for w, hit in zip(weights, matched) if hit)
    if (observed - mean) / spread < SCREEN:
        return None
    return weighted_tail(chances, matched), math.fsum(chances)


def similar_pairs(model: ResponseModel, sheets: list[Sheet]) -> list[PairResult]:
    """So từng cặp trong một phòng thi, trả về các cặp giống nhau quá mức, nghiêm trọng nhất đứng trước."""
    comparisons = len(sheets) * (len(sheets) - 1)  # mỗi cặp được thử theo cả hai chiều chép
    found = []
    for index, first in enumerate(sheets):
        for second in sheets[index + 1 :]:
            shared = [q for q in model.items if first.answers.get(q) and second.answers.get(q)]
            if len(shared) < MIN_SHARED:
                continue
            same = [q for q in shared if first.answers[q] == second.answers[q]]
            same_wrong = [q for q in same if first.answers[q] != model.items[q].correct]
            if len(same) * 2 < len(shared) or not same_wrong:
                continue  # hai người cùng làm đúng thì không nói lên điều gì
            tried = [compare(model, first, second, shared), compare(model, second, first, shared)]
            results = [result for result in tried if result is not None]
            if not results:
                continue
            p_value, expected = min(results)
            adjusted = min(1.0, p_value * comparisons)
            if adjusted < WATCH:
                found.append(
                    PairResult(
                        first=first.attempt_id,
                        second=second.attempt_id,
                        shared=len(shared),
                        same=len(same),
                        same_wrong=len(same_wrong),
                        expected=expected,
                        questions=same_wrong,
                        p_value=p_value,
                        adjusted=adjusted,
                    )
                )
    return sorted(found, key=lambda pair: pair.p_value)


def away_seconds(details: Iterable[str]) -> int:
    """Tổng thời gian rời trang, đọc từ ghi chú "Rời trang 12 giây" do trình duyệt gửi."""
    return sum(int(match[1]) for detail in details if (match := AWAY_SECONDS.search(detail)))


def many_leaves(
    model: ResponseModel | None, sheet: Sheet, leaves: list[tuple[datetime, str]], saved: dict[int, datetime]
) -> LeaveResult | None:
    """Người rời trang nhiều lần và đủ lâu, kèm so sánh số câu đúng ngay sau khi quay lại với mức kỳ vọng.

    `leaves` gồm (thời điểm, ghi chú) của từng lần rời trang; `saved` là lúc lưu từng câu.
    """
    away = away_seconds(detail for _, detail in leaves)
    if len(leaves) < MIN_LEAVES or away < MIN_AWAY:
        return None
    if model is None:
        return LeaveResult(sheet.attempt_id, len(leaves), away, 0, 0, 0.0, 1.0)
    after: set[int] = set()
    timeline = sorted((moment, question) for question, moment in saved.items() if question in model.items)
    for leave, _ in leaves:
        # Câu đầu tiên được lưu sau khi rời trang là câu đang làm lúc đó.
        current = next((q for moment, q in timeline if leave <= moment <= leave + RETURN_WINDOW), None)
        if current is not None and sheet.answers.get(current):
            after.add(current)
    rest = {q: sheet.answers.get(q, ()) == item.correct for q, item in model.items.items() if q not in after}
    theta = model.solve_ability(rest)
    chances = [model.right_probability(theta, q) for q in after]
    right = sum(sheet.answers[q] == model.items[q].correct for q in after)
    return LeaveResult(sheet.attempt_id, len(leaves), away, len(after), right, math.fsum(chances), tail(chances, right))
