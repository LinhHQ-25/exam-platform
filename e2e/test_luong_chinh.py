"""Chạy thử trang web như người dùng thật, bằng trình duyệt Chromium trên máy tính và điện thoại.

    pip install -r e2e/requirements.txt && playwright install chromium
    npm --prefix frontend run build
    pytest e2e

Máy chủ thật được bật trên một cổng trống, dùng SQLite trong thư mục tạm, không đụng tới dữ liệu đang có.
"""

import os
import re
import socket
import subprocess
import sys
import time
import urllib.request
from pathlib import Path

import pytest
from playwright.sync_api import Browser, Page, expect, sync_playwright

ROOT = Path(__file__).resolve().parent.parent
PASSWORD = "hoa-phuong-do-88"
TEACHER_CODE = "ma-giang-vien-e2e"
PAPER = """Câu 1. Nghiệm dương của phương trình $x^2 - 9 = 0$ là
*A. 3
B. 9
C. 0
D. 1

Câu 2. Thủ đô của Việt Nam là
A. Huế
*B. Hà Nội
C. Đà Nẵng
D. Cần Thơ
"""
RIGHT = {"Nghiệm dương": "3", "Thủ đô": "Hà Nội"}


@pytest.fixture(scope="session")
def site(tmp_path_factory) -> str:
    if not (ROOT / "frontend" / "dist" / "index.html").is_file():
        pytest.exit("Chưa có frontend/dist, chạy npm run build trước.", 2)
    with socket.socket() as probe:
        probe.bind(("127.0.0.1", 0))
        port = probe.getsockname()[1]
    folder = tmp_path_factory.mktemp("may-chu")
    settings = {
        **os.environ,
        "DATABASE_URL": f"sqlite:///{(folder / 'e2e.db').as_posix()}",
        "SECRET_KEY": "khoa-chi-dung-cho-kiem-thu-e2e-0123456789",
        "TEACHER_CODE": TEACHER_CODE,
        "PYTHON_DOTENV_DISABLED": "1",  # không dùng Gmail và khoá AI thật trong .env
        "SMTP_HOST": "",  # không gửi thư, nên đăng ký xong là vào thẳng
        "PYTHONUTF8": "1",
    }
    with open(folder / "may-chu.log", "wb") as log:
        server = subprocess.Popen([sys.executable, "-m", "uvicorn", "app.main:app", "--port", str(port)], cwd=ROOT, env=settings, stdout=log, stderr=log)
        address = f"http://127.0.0.1:{port}"
        try:
            for _ in range(120):
                try:
                    urllib.request.urlopen(f"{address}/api/health", timeout=1)
                    break
                except OSError:
                    time.sleep(0.25)
            else:
                pytest.fail((folder / "may-chu.log").read_text(encoding="utf-8", errors="replace")[-3000:])
            yield address
        finally:
            server.terminate()
            server.wait(10)


@pytest.fixture(scope="session")
def browser() -> Browser:
    with sync_playwright() as play:
        chromium = play.chromium.launch()
        yield chromium
        chromium.close()


@pytest.fixture
def open_page(browser: Browser, site: str):
    """Mở một trình duyệt riêng cho mỗi người. Hết bài mà có lỗi JavaScript hay lỗi 5xx thì coi như hỏng."""
    contexts, problems = [], []

    def start(phone: bool = False) -> Page:
        size = {"width": 390, "height": 844} if phone else {"width": 1366, "height": 768}
        context = browser.new_context(base_url=site, viewport=size, is_mobile=phone, has_touch=phone, locale="vi-VN", timezone_id="Asia/Ho_Chi_Minh")
        page = context.new_page()
        page.set_default_timeout(15000)
        page.on("pageerror", lambda error: problems.append(f"{page.url}: {error}"))
        page.on("response", lambda response: response.status >= 500 and problems.append(f"{response.status} {response.url}"))
        contexts.append(context)
        return page

    yield start
    for context in contexts:
        context.close()
    assert problems == []


def register(page: Page, name: str, email: str, role: str, student_code: str = "") -> None:
    page.goto("/dang-ky")
    page.get_by_role("radio", name=role).check()
    page.get_by_label("Họ và tên").fill(name)
    if student_code:
        page.get_by_label("Mã số sinh viên").fill(student_code)
    if role == "Giảng viên":
        page.get_by_label("Mã giảng viên").fill(TEACHER_CODE)
    page.get_by_label("Email").fill(email)
    page.get_by_label("Mật khẩu", exact=True).fill(PASSWORD)
    page.get_by_role("button", name="Tạo tài khoản").click()
    page.wait_for_url(lambda url: "dang-ky" not in url)


def answer_everything(page: Page, count: int) -> None:
    for number in range(count):
        question = page.locator("#question-text")
        expect(page.get_by_text(re.compile(rf"Câu {number + 1}\s*/\s*{count}"))).to_be_visible()
        right = next(value for key, value in RIGHT.items() if key in question.inner_text())
        page.locator(".option", has_text=right).first.click()
        if number < count - 1:
            page.get_by_role("button", name="Câu tiếp theo").click()
    page.locator(".question-actions").get_by_role("button", name="Nộp bài").click()
    page.locator("dialog[open], .modal:visible").get_by_role("button", name="Nộp bài").click()


def no_sideways_scroll(page: Page) -> None:
    assert page.evaluate("document.documentElement.scrollWidth <= document.documentElement.clientWidth"), f"{page.url} bị tràn ngang"


def test_quick_test_from_paper_to_score(open_page):
    """Gia sư dán đề, mở phòng; học sinh vào bằng mã trên điện thoại, làm bài và thấy điểm; bảng điểm có tên em đó."""
    tutor = open_page()
    register(tutor, "Nguyễn Hồng Lan", "honglan@example.com", "Gia sư")
    tutor.goto("/kiem-tra-nhanh/moi")
    tutor.get_by_label("Tên bài kiểm tra").fill("Kiểm tra đầu giờ")
    tutor.locator("textarea").first.fill(PAPER)
    tutor.get_by_role("button", name="Đưa 2 câu vào đề").click()
    expect(tutor.locator(".katex").first).to_be_visible()  # công thức được vẽ, không hiện dấu $
    tutor.get_by_role("button", name="Mở phòng và lấy mã").click()
    code = tutor.locator(".room-digits").get_attribute("aria-label").removeprefix("Mã phòng ").replace(" ", "")

    pupil = open_page(phone=True)
    pupil.goto(f"/vao-thi/{code}")
    pupil.get_by_label("Họ và tên").fill("Trần Bảo Châu")
    pupil.get_by_role("button", name="Vào phòng").click()
    expect(tutor.get_by_text("Trần Bảo Châu").first).to_be_visible()  # hiện ngay nhờ WebSocket
    tutor.get_by_role("button", name=re.compile("Bắt đầu")).click()

    pupil.wait_for_selector(".option", timeout=20000)
    no_sideways_scroll(pupil)
    answer_everything(pupil, 2)
    expect(pupil.get_by_text("Đúng 2/2 câu")).to_be_visible()

    tutor.get_by_role("button", name="Kết thúc bài").click()
    tutor.get_by_role("button", name="Kết thúc và thu bài").click()
    row = tutor.get_by_role("row", name=re.compile("Trần Bảo Châu"))
    expect(row.locator(".score")).to_have_text("10")


def test_course_exam_from_class_to_result(open_page, site):
    """Giảng viên tạo lớp, giao đề; sinh viên vào lớp bằng mã, làm bài trên điện thoại; giảng viên thấy điểm."""
    teacher = open_page()
    register(teacher, "Trần Minh Hạnh", "minhhanh@example.com", "Giảng viên")

    def post(path: str, body: dict) -> dict:
        reply = teacher.request.post(f"{site}/api{path}", data=body)
        assert reply.ok, reply.text()
        return reply.json()

    # Phần chuẩn bị đi qua API cho nhanh; những gì sinh viên và giảng viên thao tác lúc thi thì bấm trên trang.
    course = post("/courses", {"name": "Toán rời rạc", "code": "TRR"})
    questions = [
        ("Nghiệm dương của phương trình $x^2 = 9$ là", ["3", "9", "0"], 0),
        ("Thủ đô của Việt Nam là", ["Huế", "Hà Nội", "Đà Nẵng"], 1),
    ]
    ids = [
        post(
            f"/courses/{course['id']}/questions",
            {"kind": "single", "content": text, "choices": [{"content": option, "is_correct": at == right} for at, option in enumerate(options)]},
        )["id"]
        for text, options, right in questions
    ]
    exam = post(f"/courses/{course['id']}/exams", {"title": "Kiểm tra thường kỳ", "items": [{"question_id": number, "points": 5} for number in ids]})
    room = post("/classes", {"name": "DHTH01", "course_id": course["id"], "term": 1, "school_year": "2026-2027"})

    student = open_page(phone=True)
    register(student, "Lê Gia Huy", "giahuy@example.com", "Sinh viên", "23000001")
    student.goto(f"/lop-hoc?ma={room['code']}")
    student.get_by_role("button", name=re.compile("Vào lớp|Tham gia")).first.click()
    expect(student.get_by_role("main").get_by_text("DHTH01").first).to_be_visible()

    teacher.goto(f"/de-thi/{exam['id']}")
    teacher.get_by_role("button", name="Giao cho lớp").click()
    dialog = teacher.locator(".modal:visible")
    dialog.get_by_label("Lớp học phần").select_option(index=1)
    opens = teacher.evaluate("() => { const at = new Date(Date.now() - 120000); at.setMinutes(at.getMinutes() - at.getTimezoneOffset()); return at.toISOString().slice(0, 16); }")
    dialog.get_by_label("Mở lúc").fill(opens)
    dialog.get_by_label("Sinh viên xem điểm và đáp án").select_option("after_submit")
    dialog.get_by_role("button", name="Giao bài").click()
    teacher.wait_for_url(re.compile(r"/bai-giao/\d+"))

    student.goto("/bai-tap")
    student.get_by_role("link", name=re.compile("Kiểm tra thường kỳ")).first.click()
    student.get_by_role("button", name="Bắt đầu làm bài").click()
    confirm = student.locator(".modal:visible").get_by_role("button", name=re.compile("Bắt đầu"))
    if confirm.count():
        confirm.click()
    student.wait_for_selector(".option")
    answer_everything(student, 2)
    student.wait_for_url(re.compile("/ket-qua/"))
    expect(student.get_by_text("Mười", exact=False).first).to_be_visible()  # điểm bằng chữ
    no_sideways_scroll(student)

    row = teacher.get_by_role("row", name=re.compile("Lê Gia Huy"))
    expect(row.locator(".score")).to_have_text("10")
