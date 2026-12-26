from fastapi import APIRouter, HTTPException, WebSocket, WebSocketDisconnect, status
from starlette.concurrency import run_in_threadpool

from app.api import Id
from app.database import get_db
from app.models import Assignment
from app.realtime import hub
from app.security import find_session, session_token

router = APIRouter(tags=["Theo dõi trực tiếp"])


def allowed(socket: WebSocket, assignment_id: Id) -> bool:
    """Phiên còn hiệu lực và đúng giảng viên của lớp."""
    try:
        token = session_token(socket)
    except HTTPException:
        return False
    if not token:
        return False
    result = False
    for db in socket.app.dependency_overrides.get(get_db, get_db)():
        session = find_session(db, token)
        assignment = db.get(Assignment, assignment_id) if session else None
        result = assignment is not None and assignment.classroom.teacher_id == session.user_id
    return result


@router.websocket("/ws/assignments/{assignment_id}")
async def monitor(socket: WebSocket, assignment_id: Id):
    """Giảng viên nhận thông báo mỗi khi sinh viên bắt đầu, trả lời, nộp bài hoặc có cảnh báo."""
    if not await run_in_threadpool(allowed, socket, assignment_id):
        await socket.close(code=status.WS_1008_POLICY_VIOLATION)
        return
    if not hub.join(assignment_id, socket):
        await socket.close(code=status.WS_1013_TRY_AGAIN_LATER)
        return
    await socket.accept()
    try:
        await socket.send_json({"type": "hello"})
        while True:
            message = await socket.receive_text()
            if message == "ping":
                # Kiểm tra lại quyền theo nhịp ping, để phiên đã đăng xuất không nghe tiếp được.
                if not await run_in_threadpool(allowed, socket, assignment_id):
                    await socket.close(code=status.WS_1008_POLICY_VIOLATION)
                    return
                await socket.send_json({"type": "pong"})
    except WebSocketDisconnect:
        pass
    finally:
        hub.leave(assignment_id, socket)
