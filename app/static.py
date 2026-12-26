"""Gửi các tệp giao diện: chọn bản nén sẵn, cho trình duyệt giữ lại và không gửi lại thứ chưa đổi.

Khi cả trăm sinh viên cùng mở trang, phần lớn dung lượng là các tệp này chứ không phải dữ liệu.
"""

import mimetypes
from pathlib import Path

from starlette.requests import Request
from starlette.responses import FileResponse, Response

ENCODINGS = (("br", ".br"), ("gzip", ".gz"))
FOREVER = "public, max-age=31536000, immutable"
A_WEEK = "public, max-age=604800"
# Khai báo thẳng: trên Windows, Python lấy kiểu tệp từ registry và máy nào ghi .js là text/plain thì trang sẽ trắng.
for kind, suffixes in {
    "text/javascript": (".js", ".mjs"),
    "text/css": (".css",),
    "text/html": (".html",),
    "application/json": (".json",),
    "application/manifest+json": (".webmanifest",),
    "application/wasm": (".wasm",),
    "text/plain": (".txt",),
    "image/svg+xml": (".svg",),
    "image/png": (".png",),
    "image/webp": (".webp",),
    "font/woff2": (".woff2",),
}.items():
    for suffix in suffixes:
        mimetypes.add_type(kind, suffix)


def find(root: Path, path: str) -> Path | None:
    """Tệp nằm trong thư mục giao diện, hoặc None. Đường dẫn quái lạ là không tìm thấy, không phải lỗi máy chủ."""
    try:
        file = (root / path.lstrip("/")).resolve()
        return file if file.is_file() and root in file.parents else None
    except (OSError, ValueError):
        return None


def cache_rule(path: str, query: str) -> str:
    # Tên tệp trong /assets chứa mã băm của nội dung, còn mô hình được gọi kèm mã phiên bản: đổi nội dung là đổi địa chỉ.
    if path.startswith("/assets/") or (path.startswith("/mo-hinh/") and "v=" in query):
        return FOREVER
    if path.startswith(("/onnx/", "/mediapipe/", "/anh/")):
        return A_WEEK
    return "no-cache"  # vẫn được giữ lại, nhưng phải hỏi máy chủ xem có bản mới không


def respond(request: Request, file: Path) -> Response:
    accepted = {part.split(";")[0].strip() for part in request.headers.get("accept-encoding", "").split(",")}
    kind = mimetypes.guess_type(file.name)[0] or "application/octet-stream"
    chosen, headers = file, {"Cache-Control": cache_rule(request.url.path, request.url.query)}
    for name, suffix in ENCODINGS:
        packed = file.with_name(file.name + suffix)
        if packed.is_file():
            headers["Vary"] = "Accept-Encoding"
            if name in accepted:
                chosen, headers["Content-Encoding"] = packed, name
                break
    response = FileResponse(chosen, media_type=kind, headers=headers, stat_result=chosen.stat())
    if request.headers.get("if-none-match") == response.headers["etag"]:
        keep = {name: response.headers[name] for name in ("etag", "cache-control", "vary") if name in response.headers}
        return Response(status_code=304, headers=keep)
    return response
