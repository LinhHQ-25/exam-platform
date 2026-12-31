"""Bật AI: chọn đúng mô hình, chấm thử trước, chỉ ghi .env khi dùng được, không để lộ khoá."""

import json

import httpx
import pytest

from app import ai, ai_eval, ai_setup, mail_setup

KEY = "khoa-gemini-gia-0123456789"


@pytest.fixture
def google(monkeypatch, tmp_path):
    """Giả lập cổng Gemini. `points[tên mô hình]` là điểm cho (bài đủ ý, bài không có ý nào) hoặc một mã lỗi."""
    box = {"listed": 200, "points": {}, "asked": [], "reads": ai_eval.papers()["bai-1-cau-2"]}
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
        content = json["messages"][1]["content"]
        if isinstance(content, list):
            assert content[0]["image_url"]["url"].startswith("data:image/webp;base64,")
            return httpx.Response(200, json={"choices": [{"message": {"content": box["reads"]}}]}, request=request)
        points = result[ai_setup.WRONG in content]
        return httpx.Response(200, json={"choices": [{"message": {"content": f'{{"points": {points}}}'}}]}, request=request)

    monkeypatch.setattr(httpx, "get", get)
    monkeypatch.setattr(httpx, "post", post)
    monkeypatch.setattr(mail_setup.getpass, "getpass", lambda _: f" {KEY}\n")
    monkeypatch.setattr("builtins.input", lambda _: "c")
    for name in ("AI_PROVIDER", "AI_BASE_URL", "AI_MODEL", "AI_API_KEY"):
        monkeypatch.setenv(name, "")
    path = tmp_path / ".env"
    path.write_text("SECRET_KEY=giu-nguyen\n", encoding="utf-8")
    monkeypatch.setattr(ai_setup, "ENV", path)
    box["env"] = path
    return box


def test_newest_stable_flash_comes_first_and_lite_leads_on_the_free_plan(google):
    assert ai_setup.models(KEY, True) == ["gemini-3.8-flash", "gemini-2.5-flash", "gemini-3.5-flash-lite", "gemini-3.9-flash-preview"]
    assert ai_setup.models(KEY, False) == ["gemini-3.5-flash-lite", "gemini-3.8-flash", "gemini-2.5-flash", "gemini-3.9-flash-preview"]


def test_enter_keeps_the_key_already_in_env(google, monkeypatch, capsys):
    for name, value in {"AI_PROVIDER": "openai", "AI_BASE_URL": f"{ai_setup.GEMINI}/", "AI_MODEL": "gemini-3.6-flash", "AI_API_KEY": KEY}.items():
        monkeypatch.setenv(name, value)
    monkeypatch.setattr(mail_setup.getpass, "getpass", lambda _: "")
    monkeypatch.setattr("builtins.input", lambda _: "")
    google["points"] = {"gemini-3.5-flash-lite": (2, 0)}
    assert ai_setup.main() == 0 and google["asked"][0] == "gemini-3.5-flash-lite"
    assert "AI_MODEL=gemini-3.5-flash-lite" in google["env"].read_text(encoding="utf-8")
    assert KEY not in capsys.readouterr().out


def test_setup_skips_models_that_fail_and_saves_the_one_that_grades_well(google, capsys):
    google["points"] = {"gemini-3.8-flash": 429, "gemini-2.5-flash": (2, 2), "gemini-3.5-flash-lite": (1.75, 0)}
    assert ai_setup.main() == 0
    lines = google["env"].read_text(encoding="utf-8").splitlines()
    assert lines[0] == "SECRET_KEY=giu-nguyen" and "# AI" in lines
    assert "AI_MODEL=gemini-3.5-flash-lite" in lines and f"AI_API_KEY={KEY}" in lines
    assert ai.enabled()
    shown = capsys.readouterr().out
    assert KEY not in shown  # khoá không bao giờ hiện ra màn hình
    assert "đúng 100% ký tự" in shown


def test_model_that_cannot_read_photos_is_still_used(google, capsys):
    google["points"], google["reads"] = {"gemini-3.8-flash": (2, 0)}, ai.UNREADABLE
    assert ai_setup.main() == 0
    assert "sẽ chờ giảng viên chấm" in capsys.readouterr().out and "AI_MODEL=gemini-3.8-flash" in google["env"].read_text(encoding="utf-8")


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
