"""Phần dữ liệu mẫu ngoài khoa: một quản trị viên, một gia sư dạy Toán 9 và vài người đang xin xác nhận giảng viên."""

from datetime import timedelta
from pathlib import Path
from random import Random

from sqlalchemy.orm import Session

from app import pictures, quick
from app.demo import people
from app.models import QuickEntry, QuickTest, TeacherProof, TeacherRequest, User

DOMAIN = "day.example.com"
ADMIN = ("Lâm Quốc Trung", f"quantri@{DOMAIN}")
TUTOR = ("Nguyễn Hồng Lan", f"honglan@{DOMAIN}")
CARD = Path(__file__).parent / "the-mau.webp"
ASKING = [  # (họ tên, email, nơi công tác, ghi chú, mấy giờ trước)
    ("Đặng Thuỳ Trang", "thuytrang", "Khoa Ngoại ngữ, Trường Đại học Mẫu", "Em gửi ảnh thẻ giảng viên, mã số GV-0147.", 5),
    ("Phan Đức Thịnh", "ducthinh", "Bộ môn Vật lý, Trường Đại học Mẫu", "Thẻ cũ vừa hết hạn, thẻ mới đang chờ cấp.", 29),
]


def one(text, options, right, why="", images=()):
    kind = "single" if isinstance(right, int) else "multiple"
    return dict(kind=kind, text=text, options=options, answers=[right] if isinstance(right, int) else right, accepts=[], explanation=why, images=list(images))


def short(text, accepts, why="", images=()):
    return dict(kind="short", text=text, options=[], answers=[], accepts=accepts, explanation=why, images=list(images))


# Công thức viết giữa hai dấu $, đúng như người dạy gõ trong trang soạn đề. "images" ở đây là tên tệp hình mẫu cạnh tệp này.
VIETE = [
    one("Phương trình $x^2 - 5x + 6 = 0$ có tập nghiệm là", [r"$\{2; 3\}$", r"$\{-2; -3\}$", r"$\{1; 6\}$", r"$\{-1; -6\}$"], 1, r"$2 + 3 = 5$ và $2 \cdot 3 = 6$."),
    one(r"Biệt thức $\Delta$ của phương trình $2x^2 - 3x - 5 = 0$ bằng", ["$-31$", "$49$", "$31$", "$19$"], 2, r"$\Delta = (-3)^2 - 4 \cdot 2 \cdot (-5) = 9 + 40 = 49$."),
    one("Tổng hai nghiệm của phương trình $x^2 + 7x - 8 = 0$ là", ["$7$", "$8$", "$-7$", "$-8$"], 3, r"Theo hệ thức Vi-ét, tổng hai nghiệm bằng $-\frac{b}{a} = -7$."),
    one("Tích hai nghiệm của phương trình $3x^2 - 4x - 6 = 0$ là", ["$2$", r"$\frac{4}{3}$", "$-6$", "$-2$"], 4, r"Tích hai nghiệm bằng $\frac{c}{a} = \frac{-6}{3} = -2$."),
    one("Phương trình nào có hai nghiệm trái dấu?", ["$x^2 - 3x + 1 = 0$", "$x^2 + x - 7 = 0$", "$x^2 + 4x + 4 = 0$", "$x^2 - 2x + 5 = 0$"], 2, "Hai nghiệm trái dấu khi $a$ và $c$ trái dấu."),
    one("Phương trình $x^2 - 2x + m = 0$ có nghiệm kép khi", ["$m = 1$", "$m = -1$", "$m = 2$", "$m = 4$"], 1, r"$\Delta' = 1 - m = 0$ nên $m = 1$."),
    short("Hai số có tổng bằng 9 và tích bằng 20. Số lớn hơn là bao nhiêu?", ["5"], "Hai số là nghiệm của $x^2 - 9x + 20 = 0$, tức là 4 và 5."),
    short("Gọi $x_1, x_2$ là hai nghiệm của $x^2 - 4x + 1 = 0$. Tính $x_1^2 + x_2^2$.", ["14"], "$x_1^2 + x_2^2 = (x_1 + x_2)^2 - 2x_1x_2 = 16 - 2 = 14$."),
    one("Những phương trình nào nhận $x = 1$ làm nghiệm?", ["$x^2 - 3x + 2 = 0$", "$2x^2 + x - 3 = 0$", "$x^2 + x + 2 = 0$", "$x^2 - 1 = 0$"], [1, 2, 4], "Thay $x = 1$ vào từng phương trình."),
    short("Tìm giá trị dương của $m$ để phương trình $x^2 - mx + 9 = 0$ có nghiệm kép.", ["6"], r"$\Delta = m^2 - 36 = 0$, lấy $m > 0$ nên $m = 6$."),
]  # fmt: skip
LINEAR = [
    one("Hệ số góc của đường thẳng $y = -3x + 2$ là", ["$3$", "$-3$", "$2$", "$-2$"], 2),
    one(r"Hàm số nào đồng biến trên $\mathbb{R}$?", ["$y = -x + 4$", "$y = 5 - 3x$", "$y = 2x - 1$", "$y = -0{,}5x$"], 3, "Hàm số $y = ax + b$ đồng biến khi $a > 0$."),
    one("Đồ thị hàm số $y = 2x + b$ đi qua điểm $A(1; 5)$. Khi đó $b$ bằng", ["$3$", "$2$", "$5$", "$7$"], 1, r"$5 = 2 \cdot 1 + b$ nên $b = 3$."),
    one("Đường thẳng nào song song với đường thẳng $y = 4x - 1$?", ["$y = -4x - 1$", r"$y = \frac{x}{4}$", "$y = 4x - 1$", "$y = 4x + 3$"], 4, "Cùng hệ số góc và khác tung độ gốc."),
    short("Đường thẳng $y = 3x - 6$ cắt trục hoành tại điểm có hoành độ bằng bao nhiêu?", ["2"], "$3x - 6 = 0$ khi $x = 2$."),
    short("Đường thẳng $y = ax + 1$ đi qua điểm $M(2; 7)$. Tìm $a$.", ["3"], "$7 = 2a + 1$ nên $a = 3$."),
    one("Hình bên là đồ thị của $y = x + 1$ và $y = -x + 3$. Hai đường thẳng cắt nhau tại điểm nào?", ["$(2; 1)$", "$(1; 2)$", "$(-1; 0)$", "$(0; 3)$"], 2, "$x + 1 = -x + 3$ nên $x = 1$, $y = 2$.", ["hai-duong-thang.png"]),
    short("Đường thẳng $y = -x + 4$ cùng hai trục toạ độ tạo thành tam giác có diện tích bằng bao nhiêu?", ["8"], "Tam giác vuông có hai cạnh góc vuông bằng 4."),
]  # fmt: skip
CIRCLE = [
    one("Góc nội tiếp chắn nửa đường tròn có số đo bằng", [r"$45^\circ$", r"$60^\circ$", r"$90^\circ$", r"$180^\circ$"], 3),
    one(r"Góc nội tiếp chắn cung $80^\circ$ có số đo bằng", [r"$40^\circ$", r"$80^\circ$", r"$100^\circ$", r"$160^\circ$"], 1, "Góc nội tiếp bằng nửa số đo cung bị chắn."),
    short("Đường tròn tâm $O$ bán kính 5 cm có dây $AB$ dài 8 cm như hình. Khoảng cách từ $O$ tới $AB$ là bao nhiêu xentimét?", ["3"], r"$\sqrt{5^2 - 4^2} = 3$.", ["day-cung.png"]),
    short(r"Tứ giác $ABCD$ nội tiếp đường tròn, góc $A$ bằng $75^\circ$. Góc $C$ bằng bao nhiêu độ?", ["105"], r"Hai góc đối của tứ giác nội tiếp có tổng $180^\circ$."),
    # Câu này cố ý chưa chọn đáp án, để thấy trang soạn đề nhắc như thế nào.
    dict(kind="single", text=r"Độ dài cung $60^\circ$ của đường tròn bán kính 6 cm là", options=[r"$2\pi$ cm", r"$3\pi$ cm", r"$6\pi$ cm", r"$12\pi$ cm"], answers=[], accepts=[], explanation="", images=[]),
]  # fmt: skip


def numbered(questions: list[dict]) -> list[dict]:
    return [{"id": number, **question} for number, question in enumerate(questions, start=1)]


def with_pictures(db: Session, owner: User, questions: list[dict]) -> list[dict]:
    """Lưu các tệp hình mẫu vào tài khoản người dạy, rồi thay tên tệp bằng mã hình."""
    folder = Path(__file__).parent
    return [{**question, "images": [pictures.store(db, owner, (folder / name).read_bytes()).id for name in question["images"]]} for question in questions]


def answer_of(rng: Random, question: dict, right: bool) -> dict:
    if question["kind"] == "short":
        value = question["accepts"][0]
        return {"choice_ids": [], "text": value if right else str(int(value) + rng.choice([-3, -2, -1, 1, 2, 4]))}
    if right:
        return {"choice_ids": question["answers"], "text": ""}
    wrong = [at for at in range(1, len(question["options"]) + 1) if at not in question["answers"]]
    if question["kind"] == "multiple":
        return {"choice_ids": question["answers"][:-1], "text": ""}  # sót một ý, lỗi hay gặp nhất ở câu nhiều đáp án
    return {"choice_ids": [rng.choice(wrong)], "text": ""}


def held(db: Session, rng: Random, owner: User, code: str, title: str, questions, started, minutes, pupils, absent) -> None:
    """Một buổi kiểm tra đã xong, chấm bằng đúng hàm chấm của ứng dụng."""
    test = QuickTest(
        owner_id=owner.id, code=code, title=title, mode="together", duration_minutes=minutes, shuffle=True, show_result="score",
        roster=[name for name, _ in pupils], questions=numbered(with_pictures(db, owner, questions)), state="ended", created_at=started - timedelta(hours=26),
        updated_at=started - timedelta(hours=1), started_at=started, ends_at=started + timedelta(minutes=minutes),
        ended_at=started + timedelta(minutes=minutes),
    )  # fmt: skip
    db.add(test)
    db.flush()
    for name, level in pupils:
        if name in absent:
            continue
        entry = QuickEntry(
            test_id=test.id, name=name, name_key=quick.name_key(name), token_hash=f"{rng.getrandbits(256):064x}", joined_at=started - timedelta(seconds=rng.randint(20, 400)), answers={}
        )  # fmt: skip
        quick.begin(test, entry)
        entry.started_at, entry.deadline_at = started, test.ends_at
        for position, question in enumerate(test.questions):
            if rng.random() < 0.03:
                continue
            chance = min(0.97, max(0.08, level - 0.035 * position + (0.08 if question["kind"] == "single" else -0.06)))
            entry.answers[str(question["id"])] = answer_of(rng, question, rng.random() < chance)
        used = min(1.0, rng.gauss(0.72, 0.17))
        entry.auto_submitted = used >= 1.0
        entry.submitted_at = started + timedelta(minutes=minutes * max(0.3, used))
        entry.leaves = rng.choice([0, 0, 0, 0, 0, 0, 1, 2])
        quick.grade(test, entry)
        db.add(entry)


def add_outside(db: Session, now, password_hash: str, seed: int) -> dict[str, int]:
    rng = Random(seed + 1)
    begin = now - timedelta(days=40)
    admin = User(full_name=ADMIN[0], email=ADMIN[1], password_hash=password_hash, role="admin", created_at=begin)
    tutor = User(full_name=TUTOR[0], email=TUTOR[1], password_hash=password_hash, role="tutor", created_at=begin)
    asking = [
        User(full_name=name, email=f"{slug}@{DOMAIN}", password_hash=password_hash, role="tutor", created_at=now - timedelta(hours=hours, minutes=12))
        for name, slug, _, _, hours in ASKING
    ]
    db.add_all([admin, tutor, *asking])
    db.flush()

    names: list[str] = []
    while len(names) < 24:
        name = people.full_name(rng, female_share=0.5)
        if name not in names:
            names.append(name)
    pupils = [(name, min(0.96, max(0.3, rng.gauss(0.72, 0.16)))) for name in names]
    week = now.replace(hour=12, minute=30, second=0)  # 19 giờ 30 ở Việt Nam
    held(db, rng, tutor, "HHAM9A", "Kiểm tra 15 phút: Hàm số bậc nhất", LINEAR, week - timedelta(days=9), 15, pupils, set(rng.sample(names, 2)))
    held(db, rng, tutor, "VIET9A", "Hệ thức Vi-ét và ứng dụng", VIETE, week - timedelta(days=2), 20, pupils, set(rng.sample(names, 1)))
    db.add(
        QuickTest(
            owner_id=tutor.id, code="DTRN9A", title="Ôn chương Đường tròn", mode="together", duration_minutes=15, shuffle=True,
            show_result="score", roster=names, questions=numbered(with_pictures(db, tutor, CIRCLE)), state="draft", created_at=now - timedelta(hours=3),
            updated_at=now - timedelta(hours=2),
        )  # fmt: skip
    )
    card = CARD.read_bytes()
    for user, (_, _, workplace, note, hours) in zip(asking, ASKING):
        db.add(
            TeacherRequest(
                user_id=user.id, status="open", workplace=workplace, note=note, created_at=now - timedelta(hours=hours),
                proofs=[TeacherProof(filename="the-giang-vien.webp", media_type="image/webp", size=len(card), content=card)],
            )  # fmt: skip
        )
    return {"bài kiểm tra nhanh": 3, "yêu cầu xác nhận giảng viên": len(ASKING)}
