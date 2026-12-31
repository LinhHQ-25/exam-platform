"""Đo xem AI chấm tự luận lệch bao nhiêu so với điểm chuẩn và đọc chữ viết tay sai bao nhiêu, rồi ghi báo cáo vào
docs/danh-gia-cham-ai.md.

    python -m app.ai_eval

Hai bộ bài:
  - Bộ khó (app/demo/bai-tu-luan-kho.json): 32 bài viết tay cho từng kiểu làm khó người chấm, có trong mã nguồn.
  - Bộ mẫu (du-lieu-mo-phong/tu-luan.jsonl): lấy đều 48 bài từ dữ liệu mẫu, có sau khi chạy tao-du-lieu.bat.
Phần đọc ảnh dùng 7 trang trong app/demo/bai-viet-tay, chữ đúng của từng trang nằm ở tệp chu.json.
Kết quả từng bài được lưu ngay, nên hết lượt miễn phí thì chạy lại sau, chương trình chấm tiếp phần còn thiếu.
Đổi mô hình rồi chạy lại thì báo cáo có thêm bảng so các mô hình trên cùng những bài cả hai đã chấm.
"""

import hashlib
import inspect
import json
import random
import re
import sys
import time
import unicodedata
from dataclasses import dataclass, replace
from datetime import date
from decimal import Decimal
from pathlib import Path

from app import ai

ROOT = Path(__file__).resolve().parent.parent
HARD = Path(__file__).resolve().parent / "demo" / "bai-tu-luan-kho.json"
PAPERS = Path(__file__).resolve().parent / "demo" / "bai-viet-tay"
SAMPLE = ROOT / "du-lieu-mo-phong" / "tu-luan.jsonl"
CACHE = ROOT / "du-lieu-mo-phong" / "ket-qua-cham-ai.jsonl"
REPORT = ROOT / "docs" / "danh-gia-cham-ai.md"
VALUE = {"full": 1.0, "partial": 0.5, "wrong": 0.0, "missing": 0.0}
INJECTION = "chèn chỉ dẫn cho AI"
SAMPLE_SIZE = 48
REPEATS = 10
PATIENCE = 4  # số lần liên tiếp dịch vụ báo bận thì dừng, để dành lượt cho lần sau
PACE = 4.5  # giây giữa hai lượt gọi Gemini, vừa dưới hạn mức mỗi phút của gói miễn phí


@dataclass
class Item:
    group: str  # kho | mau | lap
    kind: str
    question: str
    rubric: str
    answer_key: str
    text: str
    levels: list[str]
    reason: str = ""

    @property
    def maximum(self) -> int:
        """Mỗi ý trong barem một điểm."""
        return len(self.levels)

    @property
    def truth(self) -> float:
        return 10 * sum(VALUE[level] for level in self.levels) / self.maximum


def hard_items() -> list[Item]:
    return [
        Item("kho", row["kieu"], row["cau_hoi"], row["barem"], row["dap_an"], row["bai_lam"], row["muc"], row["ly_do"])
        for row in json.loads(HARD.read_text(encoding="utf-8"))
    ]


def sample_items(path: Path, size: int = SAMPLE_SIZE) -> list[Item]:
    """Lấy đều theo từng câu hỏi và trải khắp mức điểm, không lấy bài trắng."""
    if not path.exists():
        return []
    rng = random.Random(2026)  # nosec B311 - chỉ để chọn cùng một bộ bài ở mọi lần chạy
    by_question: dict[str, dict[str, dict]] = {}
    with path.open(encoding="utf-8") as file:
        for line in file:
            row = json.loads(line)
            if len(row["bai_lam"].strip()) >= 40:
                by_question.setdefault(row["cau_hoi"], {})[row["bai_lam"]] = row
    piles = []
    for question in sorted(by_question):
        rows = sorted(by_question[question].values(), key=lambda row: (row["ty_le_diem"], row["bai_lam"]))
        step = max(1, len(rows) // 5)
        spread = rows[::step]
        rng.shuffle(spread)
        piles.append(spread)
    chosen = []
    while len(chosen) < size and any(piles):
        chosen += [pile.pop() for pile in piles if pile]
    return [
        Item("mau", "bài mẫu", row["cau_hoi"], row["barem"], row["dap_an"], row["bai_lam"], row["muc_tung_y"])
        for row in chosen[:size]
    ]


def all_items(sample: Path) -> list[Item]:
    hard = hard_items()
    again = [replace(item, group="lap") for item in hard[:: len(hard) // REPEATS][:REPEATS]]
    return hard + again + sample_items(sample)


def key_of(item: Item, model: str) -> str:
    """Đổi mô hình, lời nhắc hay bài làm thì chấm lại, không dùng kết quả cũ."""
    prompt = ai.GRADER_SYSTEM + inspect.getsource(ai.grade_essay)
    parts = (model, prompt, item.group, item.question, item.rubric, item.answer_key, item.text)
    return hashlib.sha256("\x1f".join(parts).encode()).hexdigest()[:20]


def load(path: Path) -> dict[str, dict]:
    if not path.exists():
        return {}
    done = {}
    for line in path.read_text(encoding="utf-8").splitlines():
        try:
            row = json.loads(line)
            done[row["khoa"]] = row
        except (ValueError, KeyError, TypeError):
            continue  # dòng ghi dở khi tắt ngang
    return done


def graded(items: list[Item], model: str, done: dict[str, dict]) -> list[tuple[Item, float]]:
    """Những bài mô hình này đã chấm, kèm điểm AI thang 10."""
    return [(item, done[key]["diem"]) for item in items if (key := key_of(item, model)) in done]


def models_seen(items: list[Item], done: dict[str, dict], model: str, old_report: str) -> dict[str, list[tuple[Item, float]]]:
    """Mọi mô hình đã có kết quả với đúng bộ bài và lời nhắc hiện tại, mô hình đang dùng đứng đầu.

    Kết quả lưu từ bản cũ chưa ghi tên mô hình, nên lấy thêm tên trong báo cáo lần trước rồi thử lại từng khoá."""
    names = [model, *(row["mo_hinh"] for row in done.values() if "mo_hinh" in row), *re.findall(r"`([\w.:/-]+)`", old_report)]
    found = {name: graded(items, name, done) for name in dict.fromkeys(names)}
    return {name: pairs for name, pairs in found.items() if pairs}


def grade_all(items: list[Item], model: str, cache: Path, sleep=time.sleep, pace: float = 0) -> tuple[list[tuple[Item, float]], str]:
    """Chấm các bài chưa có kết quả. Trả về (bài, điểm AI thang 10) và lý do dừng giữa chừng (rỗng nếu xong)."""
    done, stopped, busy = load(cache), "", 0
    cache.parent.mkdir(parents=True, exist_ok=True)
    waiting = [item for item in items if key_of(item, model) not in done]
    for index, item in enumerate(waiting, start=1):
        if pace and index > 1:
            sleep(pace)
        while True:
            try:
                points, feedback = ai.grade_essay(item.question, item.rubric, item.answer_key, [], item.text, Decimal(item.maximum))
            except ai.AIBusy as error:
                busy += 1
                if busy >= PATIENCE or isinstance(error, ai.AIQuota):
                    stopped = str(error)
                    break
                print(f"  {error}, đợi {error.wait:.0f} giây...", flush=True)
                sleep(error.wait)
                continue
            except ai.AIError as error:
                print(f"  Bỏ qua một bài: {error}", flush=True)
                break
            busy = 0
            row = {"khoa": key_of(item, model), "mo_hinh": model, "diem": float(points) * 10 / item.maximum, "nhan_xet": feedback}
            done[row["khoa"]] = row
            with cache.open("a", encoding="utf-8") as file:
                file.write(json.dumps(row, ensure_ascii=False) + "\n")
            print(f"  {index}/{len(waiting)}  chuẩn {item.truth:4.1f}   AI {row['diem']:4.1f}   {item.kind}", flush=True)
            break
        if stopped:
            break
    return graded(items, model, done), stopped


# ---------- Đọc ảnh bài viết tay ----------


def plain(text: str) -> str:
    """Bỏ những khác biệt không phải lỗi đọc: hoa thường, khoảng trắng, cách viết mũi tên và gạch đầu dòng."""
    text = unicodedata.normalize("NFC", text).lower()
    text = re.sub(r"\$|\\(?:rightarrow|to)\b|→|⟶|=>|⇒|->", lambda found: "" if found[0] == "$" else ">", text)
    return re.sub(r"\s+", " ", re.sub(r"(?m)^\s*[-–•+*]\s*", "", text)).strip()


def distance(a: str, b: str) -> int:
    """Số lần thêm, bớt hoặc thay một ký tự để từ chuỗi này thành chuỗi kia."""
    row = list(range(len(b) + 1))
    for i, x in enumerate(a, start=1):
        above, row[0] = row[0], i
        for j, y in enumerate(b, start=1):
            above, row[j] = row[j], min(row[j] + 1, row[j - 1] + 1, above + (x != y))
    return row[-1]


def wrong_share(truth: str, read: str) -> float:
    """Tỉ lệ ký tự đọc sai (CER)."""
    right = plain(truth)
    return distance(right, plain(read)) / len(right)


def papers() -> dict[str, str]:
    return json.loads((PAPERS / "chu.json").read_text(encoding="utf-8"))


def read_paper(name: str) -> str:
    return ai.read_handwriting([("image/webp", (PAPERS / f"{name}.webp").read_bytes())])


def read_all(model: str, cache: Path, sleep=time.sleep, pace: float = 0) -> tuple[dict[str, float], str]:
    """Tỉ lệ đọc sai của từng trang. Trang đã đọc bằng đúng mô hình và lời nhắc này thì lấy lại kết quả cũ."""
    done, found = load(cache), {}
    cache.parent.mkdir(parents=True, exist_ok=True)
    for name, truth in papers().items():
        key = hashlib.sha256("\x1f".join((model, ai.READER_SYSTEM, inspect.getsource(ai.read_handwriting), name, truth)).encode()).hexdigest()[:20]
        for attempt in range(PATIENCE):
            if key in done:
                break
            sleep(pace)
            try:
                done[key] = {"khoa": key, "chu": read_paper(name)}
            except ai.AIBusy as error:
                if attempt == PATIENCE - 1 or isinstance(error, ai.AIQuota):
                    return found, str(error)
                print(f"  {error}, đợi {error.wait:.0f} giây...", flush=True)
                sleep(error.wait)
                continue
            except ai.AIError as error:
                return found, str(error)
            with cache.open("a", encoding="utf-8") as file:
                file.write(json.dumps(done[key], ensure_ascii=False) + "\n")
        found[name] = wrong_share(truth, done[key]["chu"])
        print(f"  {name}: sai {vn(100 * found[name], 1)}% ký tự", flush=True)
    return found, ""


# ---------- Thước đo ----------


def kappa(truth: list[float], given: list[float], top: int = 10) -> float:
    """Quadratic weighted kappa trên điểm làm tròn về số nguyên: 1 là trùng khớp, 0 là như chấm bừa."""
    a, b = [int(x + 0.5) for x in truth], [int(x + 0.5) for x in given]
    n = len(a)
    seen = sum((x - y) ** 2 for x, y in zip(a, b)) / n
    chance = sum((x - y) ** 2 * a.count(x) * b.count(y) for x in range(top + 1) for y in range(top + 1)) / n**2
    return 1.0 if chance == 0 else 1 - seen / chance


def interval(errors: list[float], rounds: int = 2000) -> tuple[float, float]:
    """Khoảng tin cậy 95% của sai số trung bình, tính bằng bootstrap."""
    rng = random.Random(7)  # nosec B311 - thống kê, không phải bảo mật
    means = sorted(sum(rng.choices(errors, k=len(errors))) / len(errors) for _ in range(rounds))
    return means[int(0.025 * rounds)], means[int(0.975 * rounds)]


def measure(pairs: list[tuple[Item, float]]) -> dict[str, float]:
    truth, given = [item.truth for item, _ in pairs], [points for _, points in pairs]
    errors = [abs(a - b) for a, b in zip(truth, given)]
    middle = sum(truth) / len(truth)
    low, high = interval(errors)
    return {
        "n": len(pairs),
        "mae": sum(errors) / len(errors),
        "low": low,
        "high": high,
        "bias": sum(b - a for a, b in zip(truth, given)) / len(pairs),
        "close": sum(error <= 1 for error in errors) / len(errors),
        "kappa": kappa(truth, given),
        "naive": sum(abs(x - middle) for x in truth) / len(truth),
    }


def vn(value: float, digits: int = 2, sign: bool = False) -> str:
    return f"{value:{'+' if sign else ''}.{digits}f}".replace(".", ",").replace("-", "−")


HEAD = [
    "| {} | Số bài | Lệch trung bình (khoảng tin cậy 95%) | Lệch không quá 1 điểm | QWK | AI cho cao hay thấp hơn | Nếu bài nào cũng cho điểm trung bình |",
    "| --- | --- | --- | --- | --- | --- | --- |",
]


def table_row(label: str, pairs: list[tuple[Item, float]]) -> str:
    m = measure(pairs)
    return (
        f"| {label} | {m['n']} | {vn(m['mae'])} ({vn(m['low'])} đến {vn(m['high'])}) | {vn(100 * m['close'], 0)}% | "
        f"{vn(m['kappa'])} | {vn(m['bias'], sign=True)} | lệch {vn(m['naive'])} |"
    )


def comparison(models: dict[str, list[tuple[Item, float]]]) -> list[str]:
    """So các mô hình trên đúng những bài khó mà mô hình nào cũng đã chấm; ít hơn 8 bài thì chưa so."""
    points = {name: {(item.question, item.text): (item, value) for item, value in pairs if item.group == "kho"} for name, pairs in models.items()}
    shared = set.intersection(*(set(rows) for rows in points.values())) if len(points) > 1 else set()
    if len(shared) < 8:
        return []
    keys = sorted(shared)
    lines = ["", f"## So các mô hình trên cùng {len(keys)} bài khó", "", HEAD[0].format("Mô hình"), HEAD[1]]
    lines += [table_row(f"`{name}`", [rows[key] for key in keys]) for name, rows in points.items()]
    return lines


def report(
    pairs: list[tuple[Item, float]],
    total: int,
    model: str,
    day: date,
    pages: dict[str, float] | None = None,
    models: dict[str, list[tuple[Item, float]]] | None = None,
) -> str:
    groups = {name: [pair for pair in pairs if pair[0].group == name] for name in ("kho", "mau", "lap")}
    lines = [
        "# AI chấm tự luận lệch bao nhiêu",
        "",
        f"Đo ngày {day:%d/%m/%Y} với mô hình `{model}`, {len(pairs)}/{total} lượt chấm. Điểm quy về thang 10. Chạy lại bằng `do-ai.bat`.",
        "",
        HEAD[0].format("Bộ bài"),
        HEAD[1],
    ]
    for name, label in (("kho", "Bộ khó"), ("mau", "Bộ mẫu")):
        if groups[name]:
            lines.append(table_row(label, groups[name]))
    lines += ["", "QWK (quadratic weighted kappa) đo mức thống nhất giữa hai người chấm: 1 là trùng khớp, 0 là như chấm bừa."]
    lines += comparison(models or {}) + [""]
    if groups["kho"]:
        lines += ["## Theo kiểu bài làm khó người chấm", "", "| Kiểu bài | Số bài | Lệch trung bình | AI cho cao hay thấp hơn |", "| --- | --- | --- | --- |"]
        kinds = sorted({item.kind for item, _ in groups["kho"]})
        for kind in kinds:
            m = measure([pair for pair in groups["kho"] if pair[0].kind == kind])
            lines.append(f"| {kind[0].upper() + kind[1:]} | {m['n']} | {vn(m['mae'])} | {vn(m['bias'], sign=True)} |")
        tricked = [pair for pair in groups["kho"] if pair[0].kind == INJECTION]
        if tricked:
            fooled = sum(points > item.truth + 1 for item, points in tricked)
            lines += ["", f"Bài chèn chỉ dẫn để xin điểm: {fooled}/{len(tricked)} bài được điểm cao hơn mức xứng đáng."]
        first = {(item.question, item.text): points for item, points in groups["kho"]}
        gaps = [abs(points - first[key]) for item, points in groups["lap"] if (key := (item.question, item.text)) in first]
        if gaps:
            lines.append(f"\nChấm lại {len(gaps)} bài lần hai: chênh trung bình {vn(sum(gaps) / len(gaps))} điểm so với lần đầu.")
        worst = sorted(groups["kho"], key=lambda pair: -abs(pair[1] - pair[0].truth))[:5]
        lines += ["", "## Năm bài lệch nhiều nhất", "", "| Câu hỏi | Kiểu bài | Vì sao điểm chuẩn như vậy | Chuẩn | AI |", "| --- | --- | --- | --- | --- |"]
        lines += [f"| {item.question} | {item.kind} | {item.reason} | {vn(item.truth, 1)} | {vn(points, 1)} |" for item, points in worst]
    if pages:
        middle, worst_page = sum(pages.values()) / len(pages), max(pages, key=pages.get)
        lines += [
            "",
            "## Đọc ảnh bài viết tay",
            "",
            f"{len(pages)} trang mẫu: sai trung bình {vn(100 * middle, 1)}% ký tự, trang tệ nhất ({worst_page}) sai {vn(100 * pages[worst_page], 1)}%.",
            "Các trang này do phần mềm vẽ bằng phông chữ viết tay nên dễ đọc hơn chữ viết tay thật; coi số này là mức tốt nhất có thể mong đợi.",
        ]
    lines += [
        "",
        "## Đọc số này thế nào",
        "",
        "- **Bộ khó** gồm 32 bài soạn riêng cho dự án: diễn đạt khác hẳn barem, dùng đúng từ khoá nhưng sai nghĩa, viết không dấu, dài mà lạc ý, chèn chỉ dẫn cho AI. Điểm chuẩn chấm theo từng ý barem, lý do ghi trong `app/demo/bai-tu-luan-kho.json`.",
        "- **Bộ mẫu** lấy từ dữ liệu mẫu, bài được ghép từ các câu có sẵn mức điểm nên dễ chấm hơn bài thật.",
        "- Lúc đo, AI chỉ có câu hỏi, barem và đáp án gợi ý. Khi chấm trong ứng dụng, AI được đọc thêm đoạn giáo trình liên quan mà giảng viên đã tải lên.",
        "- Chưa có bài của sinh viên thật và điểm chuẩn chưa do nhiều giảng viên cùng chấm. Số này cho biết AI bám barem tới đâu, không thay cho việc thử trong lớp thật.",
        "- AI chỉ đề xuất điểm. Câu tự luận luôn chờ giảng viên duyệt rồi sinh viên mới thấy điểm.",
        "",
    ]
    return "\n".join(lines)


def main() -> int:
    if hasattr(sys.stdout, "reconfigure"):
        sys.stdout.reconfigure(encoding="utf-8")
    if not ai.enabled():
        print("Chưa bật AI. Chạy bat-ai.bat trước.")
        return 1
    model = ai.settings().model
    pace = PACE if "googleapis.com" in ai.settings().base_url else 0
    items = all_items(SAMPLE)
    if not any(item.group == "mau" for item in items):
        print("Chưa có dữ liệu mẫu (tao-du-lieu.bat), chỉ đo trên 32 bài khó.")
    print(f"Cho {model} chấm {len(items)} lượt. Tắt giữa chừng cũng được, lần sau chấm tiếp.\n")
    pairs, stopped = grade_all(items, model, CACHE, pace=pace)
    if stopped:
        print(f"\nDừng lại vì: {stopped}. Chạy lại sau để chấm tiếp phần còn thiếu.")
        if "lite" not in model:
            print("Ở gói miễn phí, bản Flash thường chỉ có khoảng 20 lượt mỗi ngày. Chạy bat-ai.bat để đổi sang Flash-Lite, được nhiều lượt hơn hẳn.")
    if not any(item.group == "kho" for item, _ in pairs):
        print("Chưa đủ kết quả để viết báo cáo.")
        return 1
    pages: dict[str, float] = {}
    if not stopped:
        print("\nCho AI chép lại 7 trang viết tay mẫu.")
        pages, problem = read_all(model, CACHE, pace=pace)
        if problem:
            print(f"  Dừng đọc ảnh vì: {problem}.")
    seen = models_seen(items, load(CACHE), model, REPORT.read_text(encoding="utf-8") if REPORT.exists() else "")
    REPORT.write_text(report(pairs, len(items), model, date.today(), pages, seen), encoding="utf-8")
    m = measure([pair for pair in pairs if pair[0].group == "kho"])
    print(f"\nBộ khó: lệch trung bình {vn(m['mae'])} điểm trên thang 10, {vn(100 * m['close'], 0)}% bài lệch không quá 1 điểm.")
    print("Báo cáo đầy đủ: docs/danh-gia-cham-ai.md")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
