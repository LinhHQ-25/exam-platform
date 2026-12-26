"""Phát sự kiện tới người dạy đang mở màn hình theo dõi một bài giao hoặc một phòng kiểm tra nhanh.

Các API ghi dữ liệu chạy trong luồng riêng (hàm đồng bộ), còn WebSocket chạy trên
vòng lặp asyncio, nên tin nhắn được chuyển sang đúng vòng lặp của từng kết nối.

Khi web chạy nhiều tiến trình, sinh viên và giảng viên có thể nối vào hai tiến trình khác nhau.
Lúc đó sự kiện đi vòng qua LISTEN/NOTIFY của PostgreSQL để mọi tiến trình đều nhận được.
"""

import asyncio
import json
import logging
import queue
import threading
from typing import Any

import psycopg
from fastapi import WebSocket
from sqlalchemy import Engine

log = logging.getLogger("exam.live")
CHANNEL = "exam_live"
MAX_LISTENERS = 30  # số kết nối nhiều nhất cho một phòng trên một tiến trình
Room = int | str  # số là bài giao, chuỗi là phòng kiểm tra nhanh


class Hub:
    def __init__(self) -> None:
        self._rooms: dict[Room, dict[WebSocket, asyncio.AbstractEventLoop]] = {}
        self._lock = threading.Lock()
        self.bridge: Bridge | None = None

    def join(self, room: Room, socket: WebSocket) -> bool:
        with self._lock:
            members = self._rooms.setdefault(room, {})
            if len(members) >= MAX_LISTENERS:
                return False
            members[socket] = asyncio.get_running_loop()
            return True

    def leave(self, room: Room, socket: WebSocket) -> None:
        with self._lock:
            members = self._rooms.get(room, {})
            members.pop(socket, None)
            if not members:
                self._rooms.pop(room, None)

    def listeners(self, room: Room) -> int:
        with self._lock:
            return len(self._rooms.get(room, {}))

    def publish(self, room: Room, message: dict[str, Any]) -> None:
        if self.bridge is None or not self.bridge.send(room, message):
            self.deliver(room, message)

    def deliver(self, room: Room, message: dict[str, Any]) -> None:
        """Gửi tới những người đang nối vào chính tiến trình này."""
        with self._lock:
            targets = list(self._rooms.get(room, {}).items())
        for socket, loop in targets:
            if loop.is_closed():
                continue
            try:
                running = asyncio.get_running_loop()
            except RuntimeError:
                running = None
            if running is loop:
                loop.create_task(self._send(room, socket, message))
            else:
                asyncio.run_coroutine_threadsafe(self._send(room, socket, message), loop)

    async def _send(self, room: Room, socket: WebSocket, message: dict[str, Any]) -> None:
        try:
            await asyncio.wait_for(socket.send_json(message), timeout=10)
        except Exception:
            self.leave(room, socket)


class Bridge:
    """Nối các tiến trình qua PostgreSQL. Mất kết nối thì tự nối lại; trong lúc đó sự kiện vẫn tới được
    người nối cùng tiến trình, còn màn hình theo dõi tự tải lại định kỳ nên không sót dữ liệu."""

    def __init__(self, engine: Engine, hub: Hub) -> None:
        url = engine.url.set(drivername="postgresql")
        self.dsn, self.hub = url.render_as_string(hide_password=False), hub
        self.outbox: queue.Queue[str] = queue.Queue(maxsize=10_000)
        self.stop_event = threading.Event()
        self.listening = threading.Event()
        self.threads = [
            threading.Thread(target=self.keep, args=(work,), name=f"exam-live-{name}", daemon=True)
            for name, work in (("nghe", self.listen), ("gui", self.notify))
        ]

    def start(self) -> None:
        self.hub.bridge = self
        for thread in self.threads:
            thread.start()

    def stop(self) -> None:
        self.hub.bridge = None
        self.stop_event.set()
        for thread in self.threads:
            thread.join(timeout=5)

    def send(self, room: Room, message: dict[str, Any]) -> bool:
        if not self.listening.is_set():
            return False
        try:
            self.outbox.put_nowait(json.dumps({"room": room, "message": message}, ensure_ascii=False))
            return True
        except queue.Full:
            return False

    def keep(self, work) -> None:
        while not self.stop_event.is_set():
            try:
                with psycopg.connect(self.dsn, autocommit=True, connect_timeout=5) as connection:
                    work(connection)
            except psycopg.Error as error:
                log.warning("Mất kết nối sự kiện trực tiếp: %s", type(error).__name__)
                self.stop_event.wait(2)
            finally:
                if work == self.listen:
                    self.listening.clear()

    def listen(self, connection: psycopg.Connection) -> None:
        connection.execute(f"LISTEN {CHANNEL}")
        self.listening.set()
        while not self.stop_event.is_set():
            for note in connection.notifies(timeout=1):
                data = json.loads(note.payload)
                self.hub.deliver(data["room"], data["message"])

    def notify(self, connection: psycopg.Connection) -> None:
        while not self.stop_event.is_set():
            try:
                payload = self.outbox.get(timeout=1)
            except queue.Empty:
                continue
            connection.execute("SELECT pg_notify(%s, %s)", (CHANNEL, payload))


hub = Hub()
