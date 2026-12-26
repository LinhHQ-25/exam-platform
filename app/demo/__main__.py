"""Dòng lệnh: python -m app.demo [--xoa] [--giong 2026] [--mat-khau ...]"""

import argparse
import re
import secrets
import sys
import time
from pathlib import Path

from app import migrations
from app.database import SessionLocal, engine
from app.demo.behavior import TARGETS
from app.demo import outside
from app.demo.build import Builder, exists, realism, remove, write_labels

FOLDER = Path("du-lieu-mo-phong")
LABELS = {
    "ease_mean": "Độ khó trung bình (tỉ lệ đúng)",
    "ease_sd": "Độ lệch chuẩn của độ khó",
    "item_rest_mean": "Tương quan câu - phần còn lại",
    "item_rest_sd": "Độ lệch chuẩn của tương quan",
    "negative_share": "Tỉ lệ câu tương quan âm",
    "score_mean": "Điểm trung bình (trên 100)",
}


def old_password() -> str:
    """Tạo lại dữ liệu thì giữ mật khẩu cũ, khỏi phải mở tệp xem lại mỗi lần."""
    try:
        text = (FOLDER / "tai-khoan.txt").read_text(encoding="utf-8")
    except OSError:
        return ""
    found = re.search(r"^Mật khẩu chung: (\S{10,})$", text, re.MULTILINE)
    return found[1] if found else ""


def main() -> None:
    if hasattr(sys.stdout, "reconfigure"):
        sys.stdout.reconfigure(encoding="utf-8")
    parser = argparse.ArgumentParser(prog="python -m app.demo", description="Tạo hoặc xoá dữ liệu mẫu")
    parser.add_argument("--xoa", action="store_true", help="chỉ xoá dữ liệu mẫu, không đụng tới dữ liệu khác")
    parser.add_argument("--giong", type=int, default=2026, help="hạt giống ngẫu nhiên, cùng số thì ra cùng dữ liệu")
    parser.add_argument("--mat-khau", default="", help="mật khẩu chung của các tài khoản mẫu, bỏ trống thì tự sinh")
    options = parser.parse_args()

    migrations.upgrade(engine)
    with SessionLocal() as db:
        if exists(db):
            print(f"Đã xoá {remove(db)} tài khoản mẫu cũ cùng lớp, đề và bài làm.")
        if options.xoa:
            return
        password = options.mat_khau or old_password() or secrets.token_urlsafe(9)
        started = time.perf_counter()
        made = Builder(db, options.giong, password).run()
    write_labels(made, FOLDER)

    print(f"\nĐã tạo dữ liệu mẫu trong {time.perf_counter() - started:.0f} giây:")
    for name, count in made.counts.items():
        print(f"  {count:>7,} {name}".replace(",", "."))
    print("\nSo với số liệu thật dùng để hiệu chỉnh:")
    measured = realism(made)
    for key, label in LABELS.items():
        print(f"  {label:<34} {measured[key]:6.2f}   (thật: {TARGETS[key]:.2f})")
    lines = ["Tài khoản mẫu, chỉ dùng trên máy của bạn.", f"Mật khẩu chung: {password}", "", "Giảng viên:"]
    lines += [f"  {email}  ({name})" for name, email in made.logins]
    lines += ["Gia sư (chỉ dùng Kiểm tra nhanh):", f"  {outside.TUTOR[1]}  ({outside.TUTOR[0]})"]
    lines += ["Quản trị viên (duyệt giảng viên):", f"  {outside.ADMIN[1]}"]
    lines += ["Sinh viên:", "  sv2300001@sv.example.com, sv2300002@sv.example.com, ..."]
    (FOLDER / "tai-khoan.txt").write_text("\n".join(lines), encoding="utf-8")
    print("\n" + "\n".join(lines))
    print(f"\nĐã lưu lại trong {FOLDER / 'tai-khoan.txt'}")


main()
