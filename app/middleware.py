"""Lớp bao ngoài mọi yêu cầu: nhận diện, giới hạn tần suất, điều tiết khi quá tải và gắn header bảo mật."""

import asyncio
import hashlib
import logging
import secrets
import time
from contextlib import asynccontextmanager, contextmanager
from urllib.parse import urlsplit

from starlette.datastructures import Headers, MutableHeaders
from starlette.responses import Response
from starlette.types import ASGIApp, Message, Receive, Scope, Send

from app import ratelimit
from app.api import busy, problem
from app.context import client_ip, request_id, user_agent
from app.database import MAX_REQUESTS

log = logging.getLogger("exam.web")

MAX_JSON = 1024 * 1024
MAX_UPLOAD = 20 * 1024 * 1024
MAX_PHOTO = 5 * 1024 * 1024
PHOTOS_AT_ONCE = 64 * 1024 * 1024  # tổng dung lượng ảnh bài làm được giữ trong bộ nhớ cùng lúc
BODY_SECONDS = 20  # gửi nội dung chậm hơn mức này bị ngắt, không cho giữ chỗ
UPLOAD_SECONDS = 120
SLOW_SECONDS = 2.0

CSP = "; ".join(
    [
        "default-src 'self'",
        # MediaPipe và ONNX Runtime biên dịch WebAssembly trong trình duyệt; không cho phép eval hay mã viết thẳng trong trang.
        "script-src 'self' 'wasm-unsafe-eval'",
        "style-src 'self' 'unsafe-inline'",
        "img-src 'self' data: blob: https://images.unsplash.com",
        "font-src 'self' data:",
        "media-src 'self' blob:",
        "connect-src 'self' https://storage.googleapis.com",
        "worker-src 'self' blob:",
        "object-src 'none'",
        "base-uri 'self'",
        "form-action 'self'",
        "frame-ancestors 'none'",
    ]
)
SECURITY_HEADERS = {
    "Content-Security-Policy": CSP,
    "X-Content-Type-Options": "nosniff",
    "X-Frame-Options": "DENY",
    "Referrer-Policy": "same-origin",
    "Permissions-Policy": "camera=(self), microphone=(), geolocation=(), payment=(), usb=()",
    "Cross-Origin-Opener-Policy": "same-origin",
    "Cross-Origin-Resource-Policy": "same-origin",
}
# Trang tài liệu API của FastAPI tải Swagger từ CDN nên không áp CSP này.
WITHOUT_CSP = ("/api/docs",)
HEALTH = "/api/health"  # chỉ đúng đường dẫn này, vì /api/health/db có hỏi database nên vẫn phải xếp hàng
SAFE_METHODS = {"GET", "HEAD", "OPTIONS"}
# Những từ chối đáng lưu lại để nhận ra ai đang dò hệ thống.
SUSPICIOUS = {403, 413, 429}


class TooLarge(Exception):
    pass


class Overloaded(Exception):
    pass


class Gate:
    """Điều tiết khi quá tải.

    Chỉ `slots` yêu cầu được xử lý cùng lúc, phần còn lại xếp hàng. Hàng đầy hoặc chờ quá `patience` giây
    thì trả lời ngay là đang bận: thà vài người phải thử lại còn hơn mọi người cùng chờ tới khi máy chủ gục.
    Các đường dẫn của bài đang làm luôn được chừa `reserved` chỗ, trang thống kê hay danh sách không chiếm hết được.
    """

    def __init__(self, slots: int, reserved: int, queue: int, patience: float) -> None:
        self.all = asyncio.Semaphore(slots)
        self.other = asyncio.Semaphore(max(1, slots - reserved))
        self.uploads = asyncio.Semaphore(2)
        self.queue, self.patience, self.waiting = queue, patience, 0

    @asynccontextmanager
    async def enter(self, exam: bool, upload: bool):
        lanes = [self.uploads] if upload else []
        lanes += [self.all] if exam else [self.other, self.all]
        # Hàng của bài đang làm dài gấp đôi, nên khi quá tải các trang khác bị từ chối trước.
        if self.waiting >= self.queue * (2 if exam else 1):
            raise Overloaded
        held: list[asyncio.Semaphore] = []
        self.waiting += 1
        try:
            try:
                async with asyncio.timeout(self.patience):
                    for lane in lanes:
                        await lane.acquire()
                        held.append(lane)
            except TimeoutError:
                raise Overloaded from None
            finally:
                self.waiting -= 1
            yield
        finally:
            for lane in held:
                lane.release()


class Buffer:
    """Bộ nhớ dành cho ảnh bài làm đang nhận dở. Hết chỗ thì báo bận để máy khách tự gửi lại, chứ không để máy chủ cạn bộ nhớ."""

    def __init__(self, limit: int) -> None:
        self.limit, self.used = limit, 0

    @contextmanager
    def hold(self, size: int):
        if self.used + size > self.limit:
            raise Overloaded
        self.used += size
        try:
            yield
        finally:
            self.used -= size


def is_exam(path: str) -> bool:
    return path.startswith(("/api/attempts/", "/api/join/", "/api/pictures/", "/api/photo-links")) or path.endswith("/start")


async def read_body(receive: Receive, limit: int = MAX_JSON) -> list[Message]:
    """Nhận xong nội dung rồi mới xếp hàng, để máy gửi nhỏ giọt không giữ chỗ của người khác."""
    messages, size = [], 0
    while True:
        message = await receive()
        messages.append(message)
        if message["type"] != "http.request":
            return messages
        size += len(message.get("body", b""))
        if size > limit:
            raise TooLarge
        if not message.get("more_body"):
            return messages


class SecurityMiddleware:
    def __init__(self, app: ASGIApp) -> None:
        self.app = app
        self.gate = Gate(MAX_REQUESTS, reserved=MAX_REQUESTS // 3, queue=MAX_REQUESTS * 12, patience=8)
        self.buffer = Buffer(PHOTOS_AT_ONCE)

    async def __call__(self, scope: Scope, receive: Receive, send: Send) -> None:
        if scope["type"] not in ("http", "websocket"):
            await self.app(scope, receive, send)
            return
        headers = Headers(scope=scope)
        client_ip.set((scope.get("client") or ("", 0))[0][:45])
        user_agent.set(headers.get("user-agent", ""))
        request_id.set(secrets.token_hex(6))
        if scope["type"] == "websocket":
            if self.too_many(headers):
                await send({"type": "websocket.close", "code": 1013})
                return
            await self.app(scope, receive, send)
            return

        path, started, status = scope["path"], False, 0
        begin = time.perf_counter()

        async def secure_send(message: Message) -> None:
            nonlocal started, status
            if message["type"] == "http.response.start":
                started, status = True, message["status"]
                out = MutableHeaders(scope=message)
                for name, value in SECURITY_HEADERS.items():
                    if name == "Content-Security-Policy" and path.startswith(WITHOUT_CSP):
                        continue
                    out.setdefault(name, value)
                if scope["scheme"] == "https":
                    out.setdefault("Strict-Transport-Security", "max-age=31536000; includeSubDomains")
                if path.startswith("/api"):
                    # Điểm và bài làm không được nằm lại trong bộ nhớ đệm của máy dùng chung.
                    out.setdefault("Cache-Control", "no-store")
                    out["X-Request-ID"] = request_id.get()
            await send(message)

        try:
            answer = await self.handle(scope, headers, receive, secure_send)
        except TooLarge:
            answer = problem(413, "Nội dung gửi lên quá lớn.")
        except Overloaded:
            answer = busy()
        except TimeoutError:
            answer = problem(408, "Gửi nội dung quá chậm nên kết nối đã bị ngắt.")
        except Exception:
            # Chi tiết chỉ nằm trong nhật ký; bên gọi nhận mã để báo lại, không thấy cấu trúc bên trong.
            log.exception("Lỗi chưa xử lý (%s) %s %s", request_id.get(), scope["method"], path)
            answer = problem(500, "Máy chủ đang gặp sự cố. Thử lại sau ít phút.")
        if answer is not None and not started:
            await answer(scope, receive, secure_send)
        if status in SUSPICIOUS:
            log.warning("Từ chối %s (%s) %s %s từ %s", status, request_id.get(), scope["method"], path[:200], client_ip.get())
        took = time.perf_counter() - begin
        if took > SLOW_SECONDS and path.startswith("/api"):
            log.warning("Chậm %.1f giây (%s) %s %s -> %s", took, request_id.get(), scope["method"], path, status)

    async def handle(self, scope: Scope, headers: Headers, receive: Receive, send: Send) -> Response | None:
        path = scope["path"]
        if not path.startswith("/api") or path == HEALTH:
            await self.app(scope, receive, send)
            return None

        origin = headers.get("origin")
        if scope["method"] not in SAFE_METHODS and origin and urlsplit(origin).netloc != headers.get("host", ""):
            # Trình duyệt luôn gửi Origin cho yêu cầu ghi; khác tên máy chủ nghĩa là trang khác gọi tới.
            return problem(403, "Yêu cầu không đến từ trang này.")

        wait = self.too_many(headers)
        if wait:
            return problem(
                429, f"Bạn thao tác quá nhanh. Thử lại sau {wait} giây.", headers={"Retry-After": str(wait)}
            )

        exam = is_exam(path)
        upload = headers.get("content-type", "").startswith("multipart/")
        photo = upload and exam
        limit = MAX_PHOTO if photo else MAX_UPLOAD if upload else MAX_JSON
        length = headers.get("content-length", "")
        if length.isdigit() and int(length) > limit:
            raise TooLarge
        if upload and not photo:
            # Tệp không nạp trước vào bộ nhớ; bù lại chỉ hai tệp được nhận cùng lúc.
            async with self.gate.enter(False, True), asyncio.timeout(UPLOAD_SECONDS):
                await self.app(scope, self.counted(receive), send)
            return None

        messages: list[Message] = []

        async def replay() -> Message:
            return messages.pop(0) if messages else await receive()

        # Cuối giờ cả lớp cùng gửi ảnh bài viết tay: nhận xong từng ảnh rồi mới vào hàng, nên một chiếc điện thoại mạng
        # yếu không giữ chỗ của ai, và ảnh đi cùng làn ưu tiên với việc lưu bài.
        with self.buffer.hold((int(length) if length.isdigit() else limit) if photo else 0):
            async with asyncio.timeout(UPLOAD_SECONDS if photo else BODY_SECONDS):
                messages.extend(await read_body(receive, limit))
            async with self.gate.enter(exam, False):
                await self.app(scope, replay, send)
        return None

    @staticmethod
    def counted(receive: Receive) -> Receive:
        received = 0

        async def limited() -> Message:
            nonlocal received
            message = await receive()
            received += len(message.get("body", b""))
            if received > MAX_UPLOAD:
                raise TooLarge
            return message

        return limited

    @staticmethod
    def too_many(headers: Headers) -> int:
        """Giới hạn chung, rộng hơn hẳn mức dùng thật; chỉ chặn công cụ gọi liên tục."""
        waits = [ratelimit.traffic_by_ip.take(client_ip.get())]
        ticket = headers.get("authorization") or headers.get("cookie")
        if ticket:
            waits.append(ratelimit.traffic_by_session.take(hashlib.sha256(ticket.encode()).hexdigest()[:24]))
        return max(waits)
