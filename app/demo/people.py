"""Tên người và nhóm lớp giả lập.

Tỉ lệ họ lấy theo sách "100 họ phổ biến ở Việt Nam" (NXB Khoa học Xã hội, 2022) và số liệu báo chí dẫn lại;
xem docs/du-lieu-mau.md. Tên được ghép ngẫu nhiên, không lấy từ danh sách sinh viên thật nào.
"""

from random import Random

SURNAMES = [
    ("Nguyễn", 31.5), ("Trần", 10.9), ("Lê", 8.9), ("Phạm", 5.9), ("Huỳnh", 3.2), ("Hoàng", 1.9), ("Phan", 4.5),
    ("Võ", 2.6), ("Vũ", 1.3), ("Đặng", 2.1), ("Bùi", 2.0), ("Đỗ", 1.4), ("Hồ", 1.5), ("Ngô", 1.3), ("Dương", 1.4),
    ("Đinh", 1.0), ("Trương", 1.6), ("Lý", 0.5), ("Lâm", 0.5), ("Mai", 0.5), ("Đoàn", 0.6), ("Trịnh", 0.5), ("Châu", 0.3),
]  # fmt: skip
MALE = (
    ["Văn", "Minh", "Quốc", "Hoàng", "Đức", "Thanh", "Gia", "Hữu", "Anh", "Nhật", "Tấn", "Công", "Trung", "Khánh"],
    ["An", "Bảo", "Cường", "Duy", "Dũng", "Đạt", "Hải", "Hiếu", "Hoàng", "Huy", "Hưng", "Khang", "Khoa", "Khôi", "Kiệt",
     "Long", "Lộc", "Minh", "Nam", "Nghĩa", "Nhân", "Phát", "Phong", "Phúc", "Quân", "Sơn", "Tài", "Thắng", "Thành",
     "Thịnh", "Tiến", "Toàn", "Trí", "Trường", "Tuấn", "Vinh"],
)  # fmt: skip
FEMALE = (
    ["Thị", "Ngọc", "Thu", "Minh", "Thanh", "Phương", "Mỹ", "Kim", "Bảo", "Khánh", "Hồng", "Thảo"],
    ["Anh", "Chi", "Dung", "Duyên", "Giang", "Hà", "Hân", "Hiền", "Hương", "Lan", "Linh", "Loan", "Ly", "Mai", "My",
     "Nga", "Ngân", "Ngọc", "Nhi", "Như", "Oanh", "Quỳnh", "Tâm", "Thảo", "Thư", "Thuỳ", "Trâm", "Trang", "Trinh", "Tú",
     "Uyên", "Vân", "Vy", "Yến"],
)  # fmt: skip


def full_name(rng: Random, female_share: float = 0.22) -> str:
    """Ngành công nghệ thông tin ít nữ hơn nam nên tỉ lệ nữ mặc định thấp."""
    surname = rng.choices([name for name, _ in SURNAMES], [weight for _, weight in SURNAMES])[0]
    middles, givens = FEMALE if rng.random() < female_share else MALE
    middle, given = rng.choice(middles), rng.choice(givens)
    while given == middle:
        given = rng.choice(givens)
    return f"{surname} {middle} {given}"


TEACHERS = [  # (họ tên, các học phần phụ trách)
    ("Trần Thị Minh Hạnh", ["CSDL301", "CNPM304"]),
    ("Lê Quang Vinh", ["MMT302", "HDH303"]),
    ("Phạm Hoàng Nam", ["CTDL201", "TRR101"]),
    ("Võ Ngọc Diễm", ["LTHDT202", "HM401"]),
]
CLASSES = [  # (tên lớp học phần, học phần, khoá, sĩ số)
    ("DHKTPM18A", "CSDL301", 22, 48), ("DHKTPM18B", "CSDL301", 22, 52), ("DHHTTT19A", "CSDL301", 23, 44),
    ("DHKTPM17A", "CNPM304", 21, 41), ("DHKTPM17B", "CNPM304", 21, 38),
    ("DHKHMT18A", "MMT302", 22, 50), ("DHCNTT18C", "MMT302", 22, 55), ("DHKHMT18B", "HDH303", 22, 46),
    ("DHCNTT18D", "HDH303", 22, 49),
    ("DHKHMT19A", "CTDL201", 23, 56), ("DHCNTT19B", "CTDL201", 23, 58), ("DHKHMT20A", "TRR101", 24, 60),
    ("DHCNTT20A", "TRR101", 24, 62),
    ("DHKTPM19A", "LTHDT202", 23, 54), ("DHKTPM19B", "LTHDT202", 23, 51), ("DHKHMT17A", "HM401", 21, 36),
]  # fmt: skip
COHORT_SIZE = {21: 78, 22: 118, 23: 125, 24: 122}
