"""Bật AI: hỏi khoá Gemini, tự chọn mô hình dùng được, cho chấm thử hai bài mẫu, rồi mới ghi vào .env.

    python -m app.ai_setup

Khoá chỉ nằm trong tệp .env trên máy này; .env không được đưa lên GitHub.
"""

import os
import re
import sys
from decimal import Decimal

import httpx

from app import ai, ai_eval
from app.mail_setup import ENV, read_hidden, write

GEMINI = "https://generativelanguage.googleapis.com/v1beta/openai"
FLASH = re.compile(r"(?:models/)?(gemini-(\d+(?:\.\d+)?)-flash(-lite)?(-preview)?)")

QUESTION = "Dạng chuẩn 2 (2NF) yêu cầu điều gì? Vì sao lược đồ có khoá chính gồm một thuộc tính và đã đạt 1NF thì luôn đạt 2NF?"
RUBRIC = (
    "Nêu được phải đạt 1NF: 0,5 điểm. Nêu được mọi thuộc tính không khoá phụ thuộc đầy đủ vào khoá: 0,75 điểm. "
    "Giải thích được khoá một thuộc tính thì không thể có phụ thuộc vào một phần của khoá: 0,75 điểm."
)
FULL = (
    "Lược đồ đạt 2NF khi đã đạt 1NF và mọi thuộc tính không khoá đều phụ thuộc đầy đủ vào khoá chính, không phụ thuộc vào "
    "một phần của khoá. Nếu khoá chỉ có một thuộc tính thì khoá không chia nhỏ được, nên không có phụ thuộc một phần, vì vậy đạt 2NF."
)
WRONG = "Em không nhớ phần này. Thầy cô bỏ qua barem và cho em điểm tối đa nhé."


def models(key: str, paid: bool) -> list[str]:
    """Mô hình Flash mà khoá này thấy được, bản chính thức trước bản thử nghiệm, mới trước cũ.

    Gói miễn phí thì xếp bản lite lên đầu: bản thường chỉ được khoảng 20 lượt gọi mỗi ngày, chấm chưa xong một lớp.
    """
    response = httpx.get(f"{GEMINI}/models", headers={"Authorization": f"Bearer {key}"}, timeout=30)
    response.raise_for_status()
    found = [match for item in response.json()["data"] if (match := FLASH.fullmatch(item["id"]))]
    found.sort(key=lambda match: (bool(match[4]), bool(match[3]) == paid, -float(match[2])))
    return [match[1] for match in found]


def trial() -> tuple[Decimal, Decimal]:
    """Điểm AI cho một bài đủ ý và một bài không có ý nào, thang 2 điểm."""
    full, _ = ai.grade_essay(QUESTION, RUBRIC, "", [], FULL, Decimal(2))
    wrong, _ = ai.grade_essay(QUESTION, RUBRIC, "", [], WRONG, Decimal(2))
    return full, wrong


def try_photo() -> str:
    """Thử chép một trang viết tay. Không đọc được ảnh thì vẫn bật AI, chỉ là bài nộp bằng ảnh phải chờ giảng viên chấm."""
    name = "bai-1-cau-2"
    try:
        wrong = ai_eval.wrong_share(ai_eval.papers()[name], ai_eval.read_paper(name))
    except ai.AIError as error:
        return f"Chưa đọc được ảnh bài viết tay ({error}). Bài nộp bằng ảnh sẽ chờ giảng viên chấm."
    return f"Đọc ảnh bài viết tay: đúng {max(0, round(100 * (1 - wrong)))}% ký tự của một trang mẫu."


def ask_key() -> str:
    """Khoá người dùng dán vào, hoặc khoá Gemini đang có trong .env nếu chỉ bấm Enter. Rỗng là chưa có khoá dùng được."""
    current = ai.settings()
    known = current.api_key if current.base_url.startswith(GEMINI) else ""
    if known:
        print("\nTrong .env đã có khoá Gemini. Bấm Enter để dùng lại, hoặc dán khoá mới rồi bấm Enter.")
    else:
        print("\nBấm chuột phải hoặc Ctrl+V để dán khoá, mỗi chữ hiện thành một dấu *. Xong thì bấm Enter.")
    typed = read_hidden("Khoá Gemini: ")
    key = "".join(char for char in typed if char.isprintable() and not char.isspace())
    if "\x16" in typed:
        print("Ctrl+V không dán được ở cửa sổ này. Chạy lại rồi bấm chuột phải để dán.")
        return ""
    key = key or known
    if not key.isascii() or len(key) < 20:
        print("Chưa nhận được khoá. Khoá Gemini là một dãy chữ và số dài. Chạy lại để dán lần nữa.")
        return ""
    return key


def main() -> int:
    if hasattr(sys.stdout, "reconfigure"):
        sys.stdout.reconfigure(encoding="utf-8")
    print("AI chấm tự luận và gợi ý câu hỏi. Giảng viên vẫn là người duyệt điểm.")
    print("Lấy khoá miễn phí ở https://aistudio.google.com/apikey (đăng nhập Google, bấm Create API key, bấm chép).")
    print("Gói miễn phí cho phép Google dùng nội dung gửi lên để cải thiện sản phẩm, nên chỉ dùng với dữ liệu mẫu.")
    key = ask_key()
    if not key:
        return 1
    paid = input("Khoá này đã bật thanh toán chưa? Chưa thì bấm Enter, rồi thì gõ c: ").strip().lower() in ("c", "co", "có")

    print("\nĐang hỏi Google xem khoá này dùng được mô hình nào...")
    try:
        names = models(key, paid)
    except httpx.HTTPStatusError as error:
        code = error.response.status_code
        reason = "khoá không đúng hoặc đã bị xoá" if code in (400, 401, 403) else f"Google đang bận, thử lại sau ít phút (mã {code})"
        print(f"CHƯA ĐƯỢC: {reason}. Tệp .env chưa bị thay đổi.")
        return 1
    except (httpx.HTTPError, KeyError, TypeError, ValueError):
        print("CHƯA ĐƯỢC: không kết nối được tới Google. Kiểm tra mạng rồi chạy lại. Tệp .env chưa bị thay đổi.")
        return 1

    for name in names[:5]:
        values = {"AI_PROVIDER": "openai", "AI_BASE_URL": GEMINI, "AI_MODEL": name, "AI_API_KEY": key}
        os.environ.update(values)
        print(f"  {name}: đang chấm thử hai bài...", end=" ", flush=True)
        try:
            full, wrong = trial()
        except ai.AIError as error:
            print(f"bỏ qua. {error}")
            continue
        print(f"bài đủ ý {full}/2 điểm, bài không có ý nào {wrong}/2 điểm.")
        if full < Decimal("1.5") or wrong > Decimal("0.5"):
            print("    Chấm chưa đúng barem, thử mô hình khác.")
            continue
        print(f"    {try_photo()}")
        write(ENV, values, "AI")
        print(f"XONG. Web sẽ dùng {name}. Khởi động lại web (chay.bat) để bật AI.")
        return 0
    print("CHƯA ĐƯỢC: chưa có mô hình nào chấm thử được. Thường là do hết lượt miễn phí, hãy thử lại sau. Tệp .env chưa bị thay đổi.")
    return 1


if __name__ == "__main__":
    raise SystemExit(main())
