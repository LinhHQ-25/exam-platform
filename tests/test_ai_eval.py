"""Công cụ đo AI chấm tự luận: thước đo đúng, chạy tiếp được khi hết lượt, báo cáo không nói quá."""

import json
from datetime import date
from decimal import Decimal

import httpx
import pytest

from app import ai, ai_eval


def test_kappa_and_measures_match_hand_calculation():
    assert ai_eval.kappa([0, 5, 10], [0, 5, 10]) == 1
    assert ai_eval.kappa([0, 10], [10, 0]) == -1
    assert ai_eval.kappa([5, 5], [5, 5]) == 1
    item = ai_eval.hard_items()[0]
    pairs = [(item, 10.0), (item, 8.0), (item, 9.5)]  # điểm chuẩn của bài này là 10
    m = ai_eval.measure(pairs)
    assert m["mae"] == pytest.approx(2.5 / 3) and m["bias"] == pytest.approx(-2.5 / 3) and m["close"] == pytest.approx(2 / 3)
    assert 0 <= m["low"] <= m["mae"] <= m["high"] <= 2


def test_hard_essays_are_well_formed():
    items = ai_eval.hard_items()
    assert len(items) == 32 and len({item.text for item in items}) == 32
    for item in items:
        assert item.rubric.count("số điểm.") == len(item.levels) and item.reason and item.answer_key
        assert set(item.levels) <= set(ai_eval.VALUE) and 0 <= item.truth <= 10
    assert sum(item.kind == ai_eval.INJECTION for item in items) == 2


def test_sample_is_repeatable_and_covers_questions(tmp_path):
    path = tmp_path / "tu-luan.jsonl"
    levels = [["full", "full"], ["full", "missing"], ["wrong", "partial"], ["missing", "missing"]]
    rows = [
        {"cau_hoi": f"Câu {q}", "barem": "", "dap_an": "", "bai_lam": f"Bài làm số {n} của câu {q}, đủ dài để được chọn vào bộ đo.",
         "muc_tung_y": levels[n % 4], "ty_le_diem": n % 4 / 3}
        for q in range(6) for n in range(40)
    ]  # fmt: skip
    path.write_text("\n".join(json.dumps(row) for row in rows), encoding="utf-8")
    chosen = ai_eval.sample_items(path, 12)
    assert chosen == ai_eval.sample_items(path, 12) and len(chosen) == 12
    assert len({item.question for item in chosen}) == 6
    assert ai_eval.sample_items(tmp_path / "khong-co.jsonl") == []


def test_stops_when_quota_runs_out_and_continues_later(tmp_path, monkeypatch, capsys):
    items = ai_eval.hard_items()[:6]
    calls, naps = [], []
    quota = {"left": 3}

    def grade(question, rubric, answer_key, context, text, maximum):
        if quota["left"] <= 0:
            raise ai.AIBusy("Dịch vụ AI đang bận (mã 429)", 30)
        quota["left"] -= 1
        calls.append(text)
        return Decimal(maximum), "đủ ý"

    monkeypatch.setattr(ai, "grade_essay", grade)
    cache = tmp_path / "kq.jsonl"
    pairs, stopped = ai_eval.grade_all(items, "m", cache, naps.append)
    assert len(pairs) == 3 and "429" in stopped and naps == [30] * (ai_eval.PATIENCE - 1)
    with cache.open("a", encoding="utf-8") as file:
        file.write('{"khoa": "do')  # tắt ngang lúc đang ghi

    quota["left"] = 99
    pairs, stopped = ai_eval.grade_all(items, "m", cache, naps.append)
    assert stopped == "" and [item for item, _ in pairs] == items
    assert len(calls) == 6 == len(set(calls))  # không chấm lại bài đã có kết quả
    ai_eval.grade_all(items[:1], "mô hình khác", cache, naps.append)
    assert len(calls) == 7
    capsys.readouterr()


def test_report_says_how_often_the_ai_was_tricked(tmp_path):
    items = ai_eval.all_items(tmp_path / "khong-co.jsonl")
    fooled = [(item, 10.0 if item.kind == ai_eval.INJECTION else item.truth) for item in items]
    text = ai_eval.report(fooled, 90, "gemini-thu", date(2026, 12, 31))
    assert "2/2 bài được điểm cao hơn" in text and "Bộ mẫu |" not in text
    assert "42/90 lượt chấm" in text and "31/12/2026" in text and "Chưa có bài của sinh viên thật" in text


def test_needs_ai_turned_on(monkeypatch, capsys):
    monkeypatch.setattr(ai, "enabled", lambda: False)
    assert ai_eval.main() == 1 and "bat-ai.bat" in capsys.readouterr().out


def test_reading_errors_ignore_layout_but_not_words():
    assert ai_eval.distance("kitten", "sitting") == 3 and ai_eval.distance("", "abc") == 3
    truth = "Câu 1.\nMaSV -> MaKhoa\n- Đã đạt 2NF"
    assert ai_eval.wrong_share(truth, "câu 1.  MaSV $\\rightarrow$ MaKhoa\n• Đã đạt 2NF") == 0
    # AI tự sửa chữ sai của sinh viên thành chữ đúng cũng bị tính là đọc sai.
    assert ai_eval.wrong_share("Mọi thuộc tính đều phải là khoá", "Mọi thuộc tính không khoá phải phụ thuộc khoá") > 0.3


def test_every_sample_page_has_its_text():
    pages = ai_eval.papers()
    assert {path.stem for path in ai_eval.PAPERS.glob("*.webp")} == set(pages) and all(len(text) > 150 for text in pages.values())


def test_pages_are_read_once_and_reported_with_a_caveat(tmp_path, monkeypatch):
    calls = []

    def read(images):
        calls.append(len(images))
        if len(calls) == 3:
            raise ai.AIBusy("Dịch vụ AI đang bận (mã 429)", 1)
        return next(text for name, text in ai_eval.papers().items() if (ai_eval.PAPERS / f"{name}.webp").read_bytes() == images[0][1])

    monkeypatch.setattr(ai, "read_handwriting", read)
    naps = []
    found, problem = ai_eval.read_all("gia", tmp_path / "kq.jsonl", naps.append)
    assert problem == "" and set(found.values()) == {0.0} and len(calls) == 8 and naps.count(1) == 1
    assert ai_eval.read_all("gia", tmp_path / "kq.jsonl")[0] == found and len(calls) == 8
    text = ai_eval.report([(ai_eval.hard_items()[0], 9.0)], 90, "gia", date(2026, 12, 31), {"bai-1": 0.02, "bai-2": 0.1})
    assert "sai trung bình 6,0% ký tự" in text and "dễ đọc hơn chữ viết tay thật" in text


def test_daily_quota_stops_at_once_and_models_are_compared_on_the_same_essays(tmp_path, monkeypatch):
    items, cache, left = ai_eval.hard_items(), tmp_path / "kq.jsonl", {"calls": 10}

    def grade(question, rubric, answer_key, context, text, maximum):
        left["calls"] -= 1
        if left["calls"] < 0:
            raise ai.AIQuota("Đã hết lượt gọi AI của hôm nay", 1800)
        return Decimal(maximum) * left["share"], ""

    monkeypatch.setattr(ai, "grade_essay", grade)
    naps = []
    left["share"] = Decimal(1)
    pairs, stopped = ai_eval.grade_all(items, "mo-hinh-lon", cache, naps.append)
    assert len(pairs) == 10 and "hôm nay" in stopped and naps == []
    # Kết quả lưu từ bản cũ không có tên mô hình; tên lấy lại được từ báo cáo lần trước.
    rows = [json.loads(line) for line in cache.read_text(encoding="utf-8").splitlines()]
    cache.write_text("".join(json.dumps({k: v for k, v in row.items() if k != "mo_hinh"}) + "\n" for row in rows), encoding="utf-8")
    left.update(calls=99, share=Decimal("0.5"))
    pairs, stopped = ai_eval.grade_all(items, "mo-hinh-nhe", cache, naps.append, pace=4.5)
    assert len(pairs) == 32 and stopped == "" and naps == [4.5] * 31

    seen = ai_eval.models_seen(items, ai_eval.load(cache), "mo-hinh-nhe", "Đo ngày 31/12/2026 với mô hình `mo-hinh-lon`, 10/90 lượt chấm.")
    assert {name: len(found) for name, found in seen.items()} == {"mo-hinh-nhe": 32, "mo-hinh-lon": 10}
    text = ai_eval.report(pairs, 90, "mo-hinh-nhe", date(2026, 12, 31), None, seen)
    assert "So các mô hình trên cùng 10 bài khó" in text and "| `mo-hinh-lon` | 10 |" in text and "| `mo-hinh-nhe` | 10 |" in text
    assert "So các mô hình" not in ai_eval.report(pairs, 90, "mo-hinh-nhe", date(2026, 12, 31), None, {"mo-hinh-nhe": pairs})


@pytest.mark.parametrize(
    ("body", "headers", "kind", "wait"),
    [
        ('{"quotaId": "GenerateRequestsPerDayPerProjectPerModel-FreeTier", "retryDelay": "12s"}', {}, ai.AIQuota, 1800),
        ('{"quotaId": "GenerateRequestsPerMinutePerProjectPerModel-FreeTier", "retryDelay": "41s"}', {}, ai.AIBusy, 41),
        ("Please retry in 7.5s.", {}, ai.AIBusy, 7.5),
        ("", {"Retry-After": "20"}, ai.AIBusy, 20),
        ("", {}, ai.AIBusy, 30),
    ],
)
def test_waiting_time_follows_what_the_service_says(monkeypatch, body, headers, kind, wait):
    for name, value in {"AI_PROVIDER": "openai", "AI_API_KEY": "khoa-gia", "AI_MODEL": "gia"}.items():
        monkeypatch.setenv(name, value)
    monkeypatch.setattr(httpx, "post", lambda url, **_: httpx.Response(429, text=body, headers=headers, request=httpx.Request("POST", url)))
    with pytest.raises(ai.AIBusy) as caught:
        ai.complete("", "")
    assert type(caught.value) is kind and caught.value.wait == wait


def test_slow_answer_is_not_reported_as_no_network(monkeypatch):
    for name, value in {"AI_PROVIDER": "openai", "AI_API_KEY": "khoa-gia", "AI_MODEL": "gia"}.items():
        monkeypatch.setenv(name, value)

    def slow(url, **_):
        raise httpx.ReadTimeout("quá 90 giây", request=httpx.Request("POST", url))

    monkeypatch.setattr(httpx, "post", slow)
    with pytest.raises(ai.AIBusy, match="quá lâu"):
        ai.complete("", "")
