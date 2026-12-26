"""Mô phỏng cách sinh viên làm bài.

Câu trắc nghiệm theo mô hình ứng đáp câu hỏi (IRT) ba tham số:
    P(đúng) = c + (1 − c) / (1 + exp(−a (θ − b)))
θ là năng lực sinh viên, b độ khó, a độ phân biệt, c xác suất đoán mò. Các tham số được chọn sao cho
số liệu sinh ra khớp với phân tích 11.246 câu trắc nghiệm đại học thật (Slepkov và cộng sự, 2021).
"""

import math
from dataclasses import dataclass, field
from random import Random

# Mục tiêu hiệu chỉnh, xem nguồn trong docs/du-lieu-mau.md
TARGETS = {"ease_mean": 0.64, "ease_sd": 0.22, "item_rest_mean": 0.24, "item_rest_sd": 0.17, "negative_share": 0.08, "score_mean": 65}

EASE_BY_DIFFICULTY = {1: 0.85, 2: 0.69, 3: 0.51}


@dataclass
class ItemModel:
    a: float
    b: float
    c: float
    weights: list[float]  # sức hút của từng phương án sai
    seconds: float


@dataclass
class Person:
    ability: float
    speed: float  # < 1 là làm nhanh
    punctual: float  # xu hướng vào muộn
    writes_without_marks: bool
    by_course: dict[str, float] = field(default_factory=dict)

    def theta(self, course: str, rng: Random) -> float:
        if course not in self.by_course:
            self.by_course[course] = self.ability + rng.gauss(0, 0.45)
        return self.by_course[course]


def make_person(rng: Random) -> Person:
    return Person(rng.gauss(0, 1), math.exp(rng.gauss(0, 0.28)), rng.random(), rng.random() < 0.03)


def expected_ease(a: float, b: float, c: float) -> float:
    """Tỉ lệ đúng trung bình của một lớp có θ ~ N(0, 1,1²), lấy tổng trên lưới điểm."""
    total = weight = 0.0
    for step in range(-16, 17):
        theta = step / 4
        w = math.exp(-(theta**2) / (2 * 1.21))
        total += w * (c + (1 - c) / (1 + math.exp(-a * (theta - b))))
        weight += w
    return total / weight


def make_item(rng: Random, kind: str, difficulty: int, wrong_count: int, length: int) -> ItemModel:
    guess = 0.2 if kind == "single" else 0.04
    target = min(0.97, max(guess + 0.06, rng.gauss(EASE_BY_DIFFICULTY[difficulty] - (0.06 if kind == "multiple" else 0), 0.185)))
    # Khoảng 5% câu hỏi có vấn đề (mơ hồ, gài bẫy): người giỏi không làm tốt hơn, thậm chí kém hơn.
    a = rng.uniform(-0.55, 0.05) if rng.random() < 0.05 else math.exp(rng.gauss(0.08, 0.36))
    low, high = -8.0, 8.0
    for _ in range(40):
        middle = (low + high) / 2
        if (expected_ease(a, middle, guess) > target) == (a > 0):
            low = middle
        else:
            high = middle
    weights = [rng.gammavariate(0.8, 1) + 0.05 for _ in range(wrong_count)]
    # Trung vị khoảng 28–36 giây mỗi câu trắc nghiệm trong nghiên cứu nhật ký thi; câu khó và câu dài lâu hơn.
    seconds = 30 * {1: 0.75, 2: 1.05, 3: 1.7}[difficulty] * (1 + min(length, 400) / 700) * math.exp(rng.gauss(0, 0.2))
    return ItemModel(a, middle, guess, weights, seconds)


def knows(rng: Random, item: ItemModel, theta: float) -> bool:
    return rng.random() < item.c + (1 - item.c) / (1 + math.exp(-item.a * (theta - item.b)))


STRIP = str.maketrans(
    "àáảãạăằắẳẵặâầấẩẫậèéẻẽẹêềếểễệìíỉĩịòóỏõọôồốổỗộơờớởỡợùúủũụưừứửữựỳýỷỹỵđ"
    "ÀÁẢÃẠĂẰẮẲẴẶÂẦẤẨẪẬÈÉẺẼẸÊỀẾỂỄỆÌÍỈĨỊÒÓỎÕỌÔỒỐỔỖỘƠỜỚỞỠỢÙÚỦŨỤƯỪỨỬỮỰỲÝỶỸỴĐ",
    "aaaaaaaaaaaaaaaaaeeeeeeeeeeeiiiiiooooooooooooooooouuuuuuuuuuuyyyyyd"
    "AAAAAAAAAAAAAAAAAEEEEEEEEEEEIIIIIOOOOOOOOOOOOOOOOOUUUUUUUUUUUYYYYYD",
)
LEVELS = ("full", "partial", "wrong", "missing")
VALUE = {"full": 1.0, "partial": 0.5, "wrong": 0.0, "missing": 0.0}
OPENERS = ["", "", "Theo em, ", "Em xin trình bày như sau. ", "Bài làm: "]
SHORT_FORMS = [("không", "ko"), ("được", "đc"), ("với", "vs"), ("nhưng", "nhg")]


def essay_levels(rng: Random, theta: float, difficulty: int, count: int) -> list[str]:
    """Mỗi ý trong barem rơi vào một mức: đủ ý, hời hợt, sai, bỏ sót. Đây cũng là nhãn để huấn luyện mô hình chấm sau này."""
    levels = []
    for _ in range(count):
        x = theta - {1: -0.7, 2: -0.2, 3: 0.35}[difficulty] + rng.gauss(0, 0.8)
        levels.append("full" if x > 0.05 else "partial" if x > -1.0 else "wrong" if rng.random() < 0.55 else "missing")
    return levels


def write_essay(rng: Random, person: Person, components: list[tuple], levels: list[str]) -> str:
    parts = []
    for (_, _, full, partial, wrong), level in zip(components, levels):
        if level != "missing":
            parts.append({"full": full, "partial": partial, "wrong": wrong}[level])
    if len(parts) > 1 and rng.random() < 0.18:
        rng.shuffle(parts)
    style = rng.random()
    if not parts:
        return rng.choice(["", "", "Em chưa kịp làm câu này."])
    if style < 0.25:
        text = "\n".join(f"{index}. {part}" for index, part in enumerate(parts, start=1))
    elif style < 0.45:
        text = "\n".join(f"- {part}" for part in parts)
    else:
        text = rng.choice(OPENERS) + " ".join(parts)
    if rng.random() < 0.08:
        for word, short in SHORT_FORMS:
            text = text.replace(f" {word} ", f" {short} ")
    return text.translate(STRIP) if person.writes_without_marks else text


def essay_share(components: list[tuple], levels: list[str]) -> float:
    total = sum(component[1] for component in components)
    return sum(component[1] * VALUE[level] for component, level in zip(components, levels)) / total


def essay_feedback(components: list[tuple], levels: list[str]) -> str:
    groups = {level: [c[0].lower() for c, own in zip(components, levels) if own == level] for level in LEVELS}
    lines = []
    if groups["full"]:
        lines.append(f"Trình bày đủ: {', '.join(groups['full'])}.")
    if groups["partial"]:
        lines.append(f"Còn sơ sài: {', '.join(groups['partial'])}.")
    if groups["wrong"]:
        lines.append(f"Chưa đúng: {', '.join(groups['wrong'])}.")
    if groups["missing"]:
        lines.append(f"Thiếu: {', '.join(groups['missing'])}.")
    return " ".join(lines)
