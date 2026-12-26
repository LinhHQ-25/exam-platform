"""Gửi tệp giao diện: đúng bản nén, đúng thời gian lưu, không gửi lại tệp chưa đổi."""

import gzip

import pytest
from fastapi import FastAPI, Request
from fastapi.testclient import TestClient

from app import static


@pytest.fixture
def site(tmp_path):
    code = b"console.log('xin chao');" * 200
    (tmp_path / "assets").mkdir()
    (tmp_path / "assets" / "a-1.js").write_bytes(code)
    (tmp_path / "assets" / "a-1.js.gz").write_bytes(gzip.compress(code))
    (tmp_path / "index.html").write_text("<p>Trang</p>")
    app = FastAPI()

    @app.get("/{path:path}")
    def serve(path: str, request: Request):
        file = static.find(tmp_path, path)
        return static.respond(request, file) if file else {"thieu": path}

    return TestClient(app), code


def test_compressed_copy_is_sent_when_accepted(site):
    client, code = site
    packed = client.get("/assets/a-1.js", headers={"accept-encoding": "gzip"})
    plain = client.get("/assets/a-1.js", headers={"accept-encoding": "identity"})
    assert packed.content == plain.content == code
    assert packed.headers["content-encoding"] == "gzip" and int(packed.headers["content-length"]) < len(code) / 10
    assert "content-encoding" not in plain.headers and packed.headers["vary"] == "Accept-Encoding"
    assert packed.headers["content-type"].startswith("text/javascript")


def test_cache_rules_and_unchanged_files(site):
    client, _ = site
    assert "immutable" in client.get("/assets/a-1.js").headers["cache-control"]
    page = client.get("/index.html")
    assert page.headers["cache-control"] == "no-cache"
    again = client.get("/index.html", headers={"if-none-match": page.headers["etag"]})
    assert again.status_code == 304 and again.content == b""


def test_files_outside_the_folder_are_never_found(site, tmp_path):
    (tmp_path.parent / "bi-mat.txt").write_text("bi mat")
    for path in ("../bi-mat.txt", "/../bi-mat.txt", "\x00", "a" * 9000):
        assert static.find(tmp_path, path) is None
