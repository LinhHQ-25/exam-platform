"""Bật AI: chọn đúng mô hình, chấm thử trước, chỉ ghi .env khi dùng được, không để lộ khoá."""

import json

import httpx
import pytest

from app import ai, ai_setup, mail_setup

KEY = "khoa-gemini-gia-0123456789"


@pytest.fixture
def google(monkeypatch, tmp_path):
    """Giả lập cổng Gemini. `points[tên mô hình]` là điểm cho (bài đủ ý, bài không có ý nào) hoặc một mã lỗi."""
    box = {"listed": 200, "points": {}, "asked": []}
    ids = ["gemini-2.5-flash", "gemini-3.8-flash", "gemini-3.8-flash-image", "gemini-3.9-flash-preview", "gemini-3.5-flash-lite", "gemini-3.1-pro", "veo-3"]

    def get(url, headers, timeout):
        assert headers["Authorization"] == f"Bearer {KEY}"
        return httpx.Response(box["listed"], json={"data": [{"id": f"models/{name}"} for name in ids]}, request=httpx.Request("GET", url))

    def post(url, headers, json, timeout):  # noqa: A002
        result = box["points"].get(json["model"], 429)
        box["asked"].append(json["model"])
        request = httpx.Request("POST", url)
        if isinstance(result, int):
            return httpx.Response(result, json={}, request=request)
        points = result[ai_setup.WRONG in json["messages"][1]["content"]]
        return httpx.Response(200, json={"choices": [{"message": {"content": f'{{"points": {points}}}'}}]}, request=request)

    monkeypatch.setattr(httpx, "get", get)
    monkeypatch.setattr(httpx, "post", post)
    monkeypatch.setattr(mail_setup.getpass, "getpass", lambda _: f" {KEY}\n")
    for name in ("AI_PROVIDER", "AI_BASE_URL", "AI_MODEL", "AI_API_KEY"):
        monkeypatch.setenv(name, "")
    path = tmp_path / ".env"
    path.write_text("SECRET_KEY=giu-nguyen\n", encoding="utf-8")
    monkeypatch.setattr(ai_setup, "ENV", path)
    box["env"] = path
    return box


def test_newest_stable_flash_comes_first(google):
    assert ai_setup.models(KEY) == ["gemini-3.8-flash", "gemini-2.5-flash", "gemini-3.5-flash-lite", "gemini-3.9-flash-preview"]


def test_setup_skips_models_that_fail_and_saves_the_one_that_grades_well(google, capsys):
    google["points"] = {"gemini-3.8-flash": 429, "gemini-2.5-flash": (2, 2), "gemini-3.5-flash-lite": (1.75, 0)}
    assert ai_setup.main() == 0
    lines = google["env"].read_text(encoding="utf-8").splitlines()
    assert lines[0] == "SECRET_KEY=giu-nguyen" and "# AI" in lines
    assert "AI_MODEL=gemini-3.5-flash-lite" in lines and f"AI_API_KEY={KEY}" in lines
    assert ai.enabled()
    assert KEY not in capsys.readouterr().out  # khoá không bao giờ hiện ra màn hình


@pytest.mark.parametrize("listed", [400, 403, 503])
def test_bad_key_or_busy_google_leaves_env_alone(google, capsys, listed):
    google["listed"] = listed
    assert ai_setup.main() == 1 and google["asked"] == []
    assert google["env"].read_text(encoding="utf-8") == "SECRET_KEY=giu-nguyen\n"
    assert ("đang bận" if listed == 503 else "khoá không đúng") in capsys.readouterr().out


def test_no_model_works_or_nothing_pasted(google, monkeypatch, capsys):
    assert ai_setup.main() == 1
    assert "hết lượt miễn phí" in capsys.readouterr().out
    monkeypatch.setattr(mail_setup.getpass, "getpass", lambda _: "\x16")
    assert ai_setup.main() == 1 and "chuột phải" in capsys.readouterr().out
    monkeypatch.setattr(mail_setup.getpass, "getpass", lambda _: "")
    assert ai_setup.main() == 1
    assert json.dumps(google["env"].read_text(encoding="utf-8")) == '"SECRET_KEY=giu-nguyen\\n"'
