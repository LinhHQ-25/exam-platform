"""Việc chạy nền trong cùng tiến trình web: tự nộp bài hết giờ và chấm tự luận bằng AI.

Khi web chạy nhiều tiến trình, chỉ tiến trình giữ được khoá tư vấn của PostgreSQL mới làm việc nền;
tiến trình đó tắt thì khoá tự nhả và tiến trình khác nhận thay.

Hàng đợi chính là bảng answers (trạng thái waiting_ai), nên khởi động lại máy chủ
cũng không mất việc đang chờ.
"""

import logging
import threading
import time

from sqlalchemy import Connection, delete, select, text
from sqlalchemy.orm import Session, sessionmaker

from app import ai, ratelimit
from app.grading import exam_items, expire_overdue, lock_attempt, recompute
from app.models import Answer, Attempt, PasswordReset
from app.realtime import hub
from app.routers.documents import course_context
from app.security import purge_sessions
from app.timeutil import now

log = logging.getLogger("exam.worker")


def grade_one(db: Session, attempt_id: int, question_id: int) -> None:
    answer = db.get(Answer, (attempt_id, question_id))
    attempt = db.get(Attempt, attempt_id)
    item = exam_items(attempt).get(question_id)
    if answer is None or item is None or answer.grade_status != "waiting_ai":
        return
    question, text, maximum = item.question, answer.text, item.points
    context = course_context(db, question.course_id, f"{question.content}\n{question.rubric}\n{text}")
    request = (question.content, question.rubric, question.explanation, context, text, maximum)
    assignment_id, student_id = attempt.assignment_id, attempt.student_id
    # Trả kết nối trước khi gọi AI: mỗi lượt gọi có thể mất cả phút.
    db.commit()
    points = feedback = None
    problem = ""
    try:
        points, feedback = ai.grade_essay(*request)
    except ai.AIError as error:
        problem = str(error)
    attempt = lock_attempt(db, db.get(Attempt, attempt_id))
    answer = db.get(Answer, (attempt_id, question_id), populate_existing=True)
    if answer is None or answer.grade_status != "waiting_ai":
        db.rollback()  # giảng viên đã chấm tay trong lúc chờ: giữ điểm của giảng viên
        return
    answer.ai_error = problem
    answer.points = points
    if points is not None:
        answer.ai_points = points
        answer.ai_feedback = feedback
        answer.feedback = feedback
    answer.grade_status = "needs_review"
    recompute(attempt)
    db.commit()
    hub.publish(assignment_id, {"type": "attempt", "student_id": student_id})


def run_once(session_factory: sessionmaker, batch: int = 5) -> int:
    with session_factory() as db:
        done = expire_overdue(db)
        if not ai.enabled():
            return done
        waiting = db.execute(
            select(Answer.attempt_id, Answer.question_id)
            .where(Answer.grade_status == "waiting_ai")
            .order_by(Answer.saved_at)
            .limit(batch)
        ).all()
        for attempt_id, question_id in waiting:
            grade_one(db, attempt_id, question_id)
        return done + len(waiting)


LEADER_KEY = 7_202_613


class Worker:
    def __init__(self, session_factory: sessionmaker, interval: float = 3.0) -> None:
        self.session_factory = session_factory
        self.interval = interval
        self.stop_event = threading.Event()
        self.thread = threading.Thread(target=self.loop, name="exam-worker", daemon=True)
        self.seat: Connection | None = None

    def start(self) -> None:
        self.thread.start()

    def stop(self) -> None:
        self.stop_event.set()
        self.thread.join(timeout=10)

    def leads(self) -> bool:
        """Tiến trình này có đang giữ quyền làm việc nền không. Khoá gắn với một kết nối được giữ riêng."""
        engine = self.session_factory.kw["bind"]
        if engine.dialect.name != "postgresql":
            return True
        try:
            if self.seat is not None:
                self.seat.execute(text("SELECT 1"))
                return True
            seat = engine.connect().execution_options(isolation_level="AUTOCOMMIT")
            if seat.scalar(text("SELECT pg_try_advisory_lock(:key)"), {"key": LEADER_KEY}):
                self.seat = seat
                return True
            seat.close()
        except Exception:
            self.give_up()
            raise
        return False

    def give_up(self) -> None:
        if self.seat is not None:
            # Đóng hẳn kết nối thay vì trả về pool, để PostgreSQL nhả khoá ngay.
            self.seat.invalidate()
            self.seat.close()
            self.seat = None

    def loop(self) -> None:
        last_purge = float("-inf")
        while not self.stop_event.is_set():
            try:
                if not self.leads():
                    self.stop_event.wait(self.interval * 3)
                    continue
                run_once(self.session_factory)
                if time.monotonic() - last_purge > 3600:
                    last_purge = time.monotonic()
                    with self.session_factory() as db:
                        purge_sessions(db)
                        ratelimit.purge(db)
                        db.execute(delete(PasswordReset).where(PasswordReset.expires_at < now()))
                        db.commit()
            except Exception:
                log.exception("Lỗi khi chạy việc nền")
            self.stop_event.wait(self.interval)
        self.give_up()
