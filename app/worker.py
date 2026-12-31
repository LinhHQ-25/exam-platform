"""Việc chạy nền trong cùng tiến trình web: tự nộp bài hết giờ và chấm tự luận bằng AI.

Khi web chạy nhiều tiến trình, chỉ tiến trình giữ được khoá tư vấn của PostgreSQL mới làm việc nền;
tiến trình đó tắt thì khoá tự nhả và tiến trình khác nhận thay.

Hàng đợi chính là bảng answers (trạng thái waiting_ai), nên khởi động lại máy chủ
cũng không mất việc đang chờ.
"""

import logging
import threading
import time
from datetime import timedelta

from sqlalchemy import Connection, delete, select, text, update
from sqlalchemy.orm import Session, sessionmaker

from app import ai, photos, quick, ratelimit
from app.grading import exam_items, expire_overdue, lock_attempt, recompute
from app.models import Answer, Attempt, AuditLog, EmailCode, PasswordReset, User
from app.pictures import purge_unused
from app.realtime import hub
from app.routers.documents import course_context
from app.routers.teacher_requests import purge_proofs
from app.security import purge_sessions
from app.timeutil import aware, now

log = logging.getLogger("exam.worker")
GIVE_UP_AFTER = timedelta(hours=6)  # AI bận mãi thì chuyển cho giảng viên chấm tay
KEEP_LOGS = timedelta(days=730)
UNVERIFIED = timedelta(days=3)


def grade_one(db: Session, attempt_id: int, question_id: int) -> bool:
    """Chấm một câu đang chờ; False khi không còn gì để chấm."""
    answer = db.get(Answer, (attempt_id, question_id))
    attempt = db.get(Attempt, attempt_id)
    item = exam_items(attempt).get(question_id)
    if answer is None or item is None or answer.grade_status != "waiting_ai":
        return False
    question, typed, transcript, maximum = item.question, answer.text, answer.transcript, item.points
    pages = photos.contents(db, attempt_id, question_id) if answer.photo_count and not transcript else []
    course_id, content, rubric, model_answer = question.course_id, question.content, question.rubric, question.explanation
    if question.images:
        content += f"\n(Câu hỏi có {len(question.images)} hình kèm theo mà bạn không xem được. Nếu phải thấy hình mới chấm được thì ghi rõ trong nhận xét.)"
    assignment_id, student_id = attempt.assignment_id, attempt.student_id
    patient = now() - aware(attempt.submitted_at or answer.saved_at) < GIVE_UP_AFTER
    # Trả kết nối trước khi gọi AI: mỗi lượt gọi có thể mất cả phút.
    db.commit()
    points = feedback = None
    problem = ""
    try:
        if pages:
            transcript = ai.read_handwriting(pages)
            # Ghi lại ngay: bước chấm có thể phải chờ lượt gọi AI sau, khi đó không phải đọc ảnh lần nữa.
            waiting = (Answer.attempt_id == attempt_id, Answer.question_id == question_id, Answer.grade_status == "waiting_ai")
            db.execute(update(Answer).where(*waiting).values(transcript=transcript))
            db.commit()
        text = "\n\n".join(filter(None, [typed.strip(), transcript]))
        context = course_context(db, course_id, f"{content}\n{rubric}\n{text}")
        db.commit()
        points, feedback = ai.grade_essay(content, rubric, model_answer, context, text, maximum)
    except ai.AIBusy as error:
        if patient:
            raise  # để nguyên trong hàng đợi, vòng lặp nghỉ một lúc rồi thử lại
        problem = str(error)
    except ai.AIError as error:
        problem = str(error)
    attempt = lock_attempt(db, db.get(Attempt, attempt_id))
    answer = db.get(Answer, (attempt_id, question_id), populate_existing=True)
    if answer is None or answer.grade_status != "waiting_ai":
        db.rollback()  # giảng viên đã chấm tay trong lúc chờ: giữ điểm của giảng viên
        return True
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
    return True


_ai_rests_until = 0.0


def run_once(session_factory: sessionmaker, batch: int = 1) -> int:
    """Chốt bài quá giờ rồi chấm vài câu tự luận. Mỗi lượt chỉ chấm ít câu, vì gọi AI có thể mất cả phút
    mà bài hết giờ thì không nên đợi. Trả về số việc đã làm."""
    global _ai_rests_until
    with session_factory() as db:
        done = expire_overdue(db) + quick.settle_overdue(db)
        if not ai.enabled() or time.monotonic() < _ai_rests_until:
            return done
        waiting = db.execute(
            select(Answer.attempt_id, Answer.question_id)
            .where(Answer.grade_status == "waiting_ai")
            .order_by(Answer.saved_at)
            .limit(batch)
        ).all()
        for attempt_id, question_id in waiting:
            try:
                done += grade_one(db, attempt_id, question_id)
            except ai.AIBusy as error:
                db.rollback()
                _ai_rests_until = time.monotonic() + error.wait
                log.warning("%s. Thử lại sau %.0f giây.", error, error.wait)
                return done
        return done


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
        last_purge = last_sweep = float("-inf")
        while not self.stop_event.is_set():
            try:
                if not self.leads():
                    self.stop_event.wait(self.interval * 3)
                    continue
                graded = run_once(self.session_factory)
                if time.monotonic() - last_purge > 3600:
                    last_purge = time.monotonic()
                    with self.session_factory() as db:
                        purge_sessions(db)
                        ratelimit.purge(db)
                        db.execute(delete(PasswordReset).where(PasswordReset.expires_at < now()))
                        db.execute(delete(EmailCode).where(EmailCode.expires_at < now()))
                        db.execute(delete(AuditLog).where(AuditLog.at < now() - KEEP_LOGS))
                        db.commit()
                        purge_proofs(db)
                        # Đăng ký rồi bỏ dở, chưa từng nhập mã nên cũng chưa có dữ liệu gì.
                        db.execute(delete(User).where(User.must_verify.is_(True), User.created_at < now() - UNVERIFIED))
                        db.commit()
                if time.monotonic() - last_sweep > 24 * 3600:
                    last_sweep = time.monotonic()
                    with self.session_factory() as db:
                        purge_unused(db)
                if graded:
                    continue  # còn việc thì làm tiếp ngay, không nghỉ
            except Exception:
                log.exception("Lỗi khi chạy việc nền")
            self.stop_event.wait(self.interval)
        self.give_up()
