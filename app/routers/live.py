import time

from fastapi import APIRouter, HTTPException, WebSocket, WebSocketDisconnect, status
from sqlalchemy.orm import Session
from starlette.concurrency import run_in_threadpool

from app.api import Id
from app.database import get_db
from app.models import Assignment, QuickTest
from app.quick import room as quick_room
from app.realtime import Room, hub
from app.security import find_session, session_token

router = APIRouter(tags=["Theo dõi trực tiếp"])
RECHECK_SECONDS = 10  # ping dồn dập thì cũng chỉ hỏi database chừng này một lần


def teaches(db: Session, user_id: int, assignment_id: int) -> bool:
    assignment = db.get(Assignment, assignment_id)
    return assignment is not None and assignment.classroom.teacher_id == user_id


def hosts(db: Session, user_id: int, test_id: int) -> bool:
    test = db.get(QuickTest, test_id)
    return test is not None and test.owner_id == user_id


def allowed(socket: WebSocket, owns, target: int) -> bool:
    """Phiên còn hiệu lực và đúng người phụ trách."""
    try:
        token = session_token(socket)
    except HTTPException:
        return False
    if not token:
        return False
    result = False
    for db in socket.app.dependency_overrides.get(get_db, get_db)():
        session = find_session(db, token)
        result = session is not None and owns(db, session.user_id, target)
    return result


async def listen(socket: WebSocket, owns, target: int, room: Room) -> None:
    if not await run_in_threadpool(allowed, socket, owns, target):
        await socket.close(code=status.WS_1008_POLICY_VIOLATION)
        return
    if not hub.join(room, socket):
        await socket.close(code=status.WS_1013_TRY_AGAIN_LATER)
        return
    await socket.accept()
    checked = time.monotonic()
    try:
        await socket.send_json({"type": "hello"})
        while True:
            message = await socket.receive_text()
            if message == "ping":
                # Kiểm tra lại quyền theo nhịp ping, để phiên đã đăng xuất không nghe tiếp được.
                if time.monotonic() - checked > RECHECK_SECONDS:
                    if not await run_in_threadpool(allowed, socket, owns, target):
                        await socket.close(code=status.WS_1008_POLICY_VIOLATION)
                        return
                    checked = time.monotonic()
                await socket.send_json({"type": "pong"})
    except WebSocketDisconnect:
        pass
    finally:
        hub.leave(room, socket)


@router.websocket("/ws/assignments/{assignment_id}")
async def monitor(socket: WebSocket, assignment_id: Id):
    """Giảng viên nhận thông báo mỗi khi sinh viên bắt đầu, trả lời, nộp bài hoặc có cảnh báo."""
    await listen(socket, teaches, assignment_id, assignment_id)


@router.websocket("/ws/quick-tests/{test_id}")
async def monitor_quick(socket: WebSocket, test_id: Id):
    """Người dạy nhận thông báo mỗi khi có người vào phòng, trả lời hoặc nộp bài kiểm tra nhanh."""
    await listen(socket, hosts, test_id, quick_room(test_id))
