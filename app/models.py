from datetime import datetime, timezone
from decimal import Decimal

from sqlalchemy import (
    JSON,
    CheckConstraint,
    ForeignKey,
    Index,
    Numeric,
    String,
    Text,
    UniqueConstraint,
    func,
    text,
)
from sqlalchemy.orm import Mapped, mapped_column, relationship
from sqlalchemy.types import DateTime as SQLDateTime
from sqlalchemy.types import TypeDecorator

from app.database import Base


class DateTime(TypeDecorator):
    """Luôn lưu và trả về giờ UTC có múi giờ, kể cả trên SQLite (vốn bỏ mất múi giờ).

    Nhờ vậy API luôn gửi thời gian dạng ...+00:00 và trình duyệt ở múi giờ nào cũng hiểu đúng.
    """

    impl = SQLDateTime(timezone=True)
    cache_ok = True

    def __init__(self, timezone: bool = True):
        super().__init__()

    def process_bind_param(self, value, dialect):
        if value is not None and value.tzinfo is not None:
            value = value.astimezone(timezone.utc)
            if dialect.name == "sqlite":
                value = value.replace(tzinfo=None)
        return value

    def process_result_value(self, value, dialect):
        if value is not None and value.tzinfo is None:
            value = value.replace(tzinfo=timezone.utc)
        return value


class User(Base):
    __tablename__ = "users"
    __table_args__ = (CheckConstraint("role IN ('teacher', 'student')", name="ck_users_role"),)

    id: Mapped[int] = mapped_column(primary_key=True)
    full_name: Mapped[str] = mapped_column(String(100))
    email: Mapped[str] = mapped_column(String(255), unique=True)
    password_hash: Mapped[str] = mapped_column(String(255))
    role: Mapped[str] = mapped_column(String(10))
    # Mã số sinh viên do người dùng tự khai nên không ép duy nhất: người khai nhầm (hoặc cố tình)
    # không được chặn người có mã thật. Giảng viên nhìn thấy mã trong danh sách lớp để đối chiếu.
    student_code: Mapped[str] = mapped_column(String(20), default="", server_default="")
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), server_default=func.now())
    # Tài khoản bị khoá thì không đăng nhập được và mọi phiên đang mở mất hiệu lực; dữ liệu vẫn giữ nguyên.
    locked_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True))


class UserSession(Base):
    """Một lần đăng nhập trên một thiết bị. Chỉ lưu mã băm của token, nên lộ database cũng không dùng được."""

    __tablename__ = "user_sessions"

    id: Mapped[int] = mapped_column(primary_key=True)
    user_id: Mapped[int] = mapped_column(ForeignKey("users.id", ondelete="CASCADE"), index=True)
    token_hash: Mapped[str] = mapped_column(String(64), unique=True)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True))
    last_seen_at: Mapped[datetime] = mapped_column(DateTime(timezone=True))
    expires_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), index=True)
    user_agent: Mapped[str] = mapped_column(String(255), default="", server_default="")
    ip: Mapped[str] = mapped_column(String(45), default="", server_default="")

    user: Mapped[User] = relationship()


class AuditLog(Base):
    """Nhật ký các thao tác quan trọng (đăng nhập, sửa điểm, đổi đáp án...). Chỉ thêm, không sửa."""

    __tablename__ = "audit_logs"
    __table_args__ = (Index("ix_audit_logs_entity", "entity", "entity_id", "at"),)

    id: Mapped[int] = mapped_column(primary_key=True)
    at: Mapped[datetime] = mapped_column(DateTime(timezone=True), index=True)
    actor_id: Mapped[int | None] = mapped_column(ForeignKey("users.id", ondelete="SET NULL"), index=True)
    action: Mapped[str] = mapped_column(String(40))
    entity: Mapped[str] = mapped_column(String(20), default="", server_default="")
    entity_id: Mapped[int | None] = mapped_column()
    detail: Mapped[dict] = mapped_column(JSON, default=dict)
    ip: Mapped[str] = mapped_column(String(45), default="", server_default="")

    actor: Mapped[User | None] = relationship()


class PasswordReset(Base):
    """Đường dẫn đặt lại mật khẩu, dùng một lần. Chỉ lưu mã băm như phiên đăng nhập."""

    __tablename__ = "password_resets"

    id: Mapped[int] = mapped_column(primary_key=True)
    user_id: Mapped[int] = mapped_column(ForeignKey("users.id", ondelete="CASCADE"), index=True)
    token_hash: Mapped[str] = mapped_column(String(64), unique=True)
    expires_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), index=True)

    user: Mapped[User] = relationship()


class RateCounter(Base):
    """Bộ đếm giới hạn tần suất dùng chung giữa các tiến trình. Khoá là mã băm, không chứa email hay IP."""

    __tablename__ = "rate_counters"

    key: Mapped[str] = mapped_column(String(80), primary_key=True)
    hits: Mapped[int] = mapped_column()
    expires_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), index=True)


class SampleSet(Base):
    """Đề mẫu công khai ở trang Làm thử, ai cũng làm được mà không cần tài khoản."""

    __tablename__ = "sample_sets"

    id: Mapped[int] = mapped_column(primary_key=True)
    slug: Mapped[str] = mapped_column(String(60), unique=True)
    title: Mapped[str] = mapped_column(String(200))
    course: Mapped[str] = mapped_column(String(150))
    symbol: Mapped[str] = mapped_column(String(10))
    description: Mapped[str] = mapped_column(String(500))
    minutes: Mapped[int] = mapped_column()
    position: Mapped[int] = mapped_column()
    # [{"text", "options": [...], "answers": [vị trí đúng], "explanation"}]; luôn đọc trọn cả đề nên không tách bảng.
    questions: Mapped[list] = mapped_column(JSON)


class SampleResult(Base):
    """Điểm ẩn danh của một lượt làm thử, chỉ để vẽ phổ điểm thật. Không lưu ai đã làm."""

    __tablename__ = "sample_results"
    __table_args__ = (
        CheckConstraint("score >= 0 AND score <= 10", name="ck_sample_score"),
        Index("ix_sample_results_set_kind", "set_id", "quick"),
    )

    id: Mapped[int] = mapped_column(primary_key=True)
    set_id: Mapped[int] = mapped_column(ForeignKey("sample_sets.id", ondelete="CASCADE"))
    quick: Mapped[bool] = mapped_column()
    score: Mapped[Decimal] = mapped_column(Numeric(4, 2))
    at: Mapped[datetime] = mapped_column(DateTime(timezone=True))


class Course(Base):
    """Học phần của một giảng viên: gom ngân hàng câu hỏi, tài liệu và đề thi."""

    __tablename__ = "courses"
    __table_args__ = (UniqueConstraint("teacher_id", "name", name="uq_course_teacher_name"),)

    id: Mapped[int] = mapped_column(primary_key=True)
    teacher_id: Mapped[int] = mapped_column(ForeignKey("users.id"), index=True)
    name: Mapped[str] = mapped_column(String(150))
    code: Mapped[str] = mapped_column(String(20), default="", server_default="")
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), server_default=func.now())


class Classroom(Base):
    """Lớp học phần: nhóm sinh viên học một học phần trong một học kỳ."""

    __tablename__ = "classes"

    id: Mapped[int] = mapped_column(primary_key=True)
    name: Mapped[str] = mapped_column(String(100))
    code: Mapped[str] = mapped_column(String(10), unique=True)
    teacher_id: Mapped[int] = mapped_column(ForeignKey("users.id"), index=True)
    course_id: Mapped[int | None] = mapped_column(ForeignKey("courses.id", ondelete="SET NULL"), index=True)
    term: Mapped[int] = mapped_column(default=1, server_default="1")
    school_year: Mapped[str] = mapped_column(String(9), default="2026-2027", server_default="2026-2027")
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), server_default=func.now())

    teacher: Mapped["User"] = relationship()
    course: Mapped[Course | None] = relationship()
    members: Mapped[list["ClassMember"]] = relationship(
        back_populates="classroom", cascade="all, delete-orphan", order_by="ClassMember.joined_at"
    )


class ClassMember(Base):
    __tablename__ = "class_members"
    __table_args__ = (Index("ix_class_members_student_id", "student_id"),)

    class_id: Mapped[int] = mapped_column(ForeignKey("classes.id", ondelete="CASCADE"), primary_key=True)
    student_id: Mapped[int] = mapped_column(ForeignKey("users.id", ondelete="CASCADE"), primary_key=True)
    joined_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), server_default=func.now())

    classroom: Mapped[Classroom] = relationship(back_populates="members")
    student: Mapped["User"] = relationship()


class Question(Base):
    __tablename__ = "questions"
    __table_args__ = (
        CheckConstraint("kind IN ('single', 'multiple', 'essay')", name="ck_questions_kind"),
        CheckConstraint("difficulty BETWEEN 1 AND 3", name="ck_questions_difficulty"),
        Index("ix_questions_bank", "course_id", "archived", "chapter"),
    )

    id: Mapped[int] = mapped_column(primary_key=True)
    course_id: Mapped[int] = mapped_column(ForeignKey("courses.id", ondelete="CASCADE"), index=True)
    teacher_id: Mapped[int] = mapped_column(ForeignKey("users.id"), index=True)
    kind: Mapped[str] = mapped_column(String(10))
    chapter: Mapped[str] = mapped_column(String(150), default="", server_default="")
    difficulty: Mapped[int] = mapped_column(default=2, server_default="2")
    content: Mapped[str] = mapped_column(Text)
    explanation: Mapped[str] = mapped_column(Text, default="", server_default="")
    rubric: Mapped[str] = mapped_column(Text, default="", server_default="")
    archived: Mapped[bool] = mapped_column(default=False, server_default="false")
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), server_default=func.now())
    updated_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), server_default=func.now(), onupdate=func.now()
    )

    choices: Mapped[list["Choice"]] = relationship(
        cascade="all, delete-orphan", order_by="Choice.position", lazy="selectin"
    )


class Choice(Base):
    __tablename__ = "choices"

    id: Mapped[int] = mapped_column(primary_key=True)
    question_id: Mapped[int] = mapped_column(ForeignKey("questions.id", ondelete="CASCADE"), index=True)
    position: Mapped[int] = mapped_column(default=0)
    content: Mapped[str] = mapped_column(Text)
    is_correct: Mapped[bool] = mapped_column(default=False)


class Exam(Base):
    """Đề thi: một danh sách câu hỏi có điểm, dùng lại được cho nhiều lớp."""

    __tablename__ = "exams"

    id: Mapped[int] = mapped_column(primary_key=True)
    course_id: Mapped[int] = mapped_column(ForeignKey("courses.id", ondelete="CASCADE"), index=True)
    teacher_id: Mapped[int] = mapped_column(ForeignKey("users.id"), index=True)
    title: Mapped[str] = mapped_column(String(200))
    description: Mapped[str] = mapped_column(Text, default="", server_default="")
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), server_default=func.now())
    updated_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), server_default=func.now(), onupdate=func.now()
    )

    course: Mapped[Course] = relationship()
    items: Mapped[list["ExamQuestion"]] = relationship(
        cascade="all, delete-orphan", order_by="ExamQuestion.position", lazy="selectin"
    )


class ExamQuestion(Base):
    __tablename__ = "exam_questions"
    __table_args__ = (
        CheckConstraint("points > 0", name="ck_exam_questions_points"),
        Index("ix_exam_questions_question_id", "question_id"),
    )

    exam_id: Mapped[int] = mapped_column(ForeignKey("exams.id", ondelete="CASCADE"), primary_key=True)
    question_id: Mapped[int] = mapped_column(ForeignKey("questions.id"), primary_key=True)
    position: Mapped[int]
    points: Mapped[Decimal] = mapped_column(Numeric(5, 2))

    question: Mapped[Question] = relationship(lazy="selectin")


class Assignment(Base):
    """Một lần giao đề cho một lớp học phần, có khung giờ và cấu hình riêng."""

    __tablename__ = "assignments"
    __table_args__ = (
        CheckConstraint("show_result IN ('after_submit', 'after_close', 'never')", name="ck_assignments_show"),
        CheckConstraint("closes_at > opens_at", name="ck_assignments_window"),
        CheckConstraint("duration_minutes > 0", name="ck_assignments_duration"),
    )

    id: Mapped[int] = mapped_column(primary_key=True)
    exam_id: Mapped[int] = mapped_column(ForeignKey("exams.id"), index=True)
    class_id: Mapped[int] = mapped_column(ForeignKey("classes.id", ondelete="CASCADE"), index=True)
    title: Mapped[str] = mapped_column(String(200))
    opens_at: Mapped[datetime] = mapped_column(DateTime(timezone=True))
    closes_at: Mapped[datetime] = mapped_column(DateTime(timezone=True))
    duration_minutes: Mapped[int]
    shuffle_questions: Mapped[bool] = mapped_column(default=True)
    shuffle_choices: Mapped[bool] = mapped_column(default=True)
    show_result: Mapped[str] = mapped_column(String(15), default="after_close")
    proctoring: Mapped[bool] = mapped_column(default=False)
    # Bài được dùng tài liệu giấy thì camera không cảnh báo khi thấy sách vở.
    open_book: Mapped[bool] = mapped_column(default=False, server_default="false")
    allow_review: Mapped[bool] = mapped_column(default=False)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), server_default=func.now())

    exam: Mapped[Exam] = relationship()
    classroom: Mapped[Classroom] = relationship()


class Attempt(Base):
    __tablename__ = "attempts"
    __table_args__ = (
        UniqueConstraint("assignment_id", "student_id", name="uq_attempt_assignment_student"),
        # Việc nền quét các bài quá giờ mỗi 3 giây; chỉ mục từng phần chỉ chứa bài đang làm nên rất nhỏ.
        Index("ix_attempts_open", "deadline_at", postgresql_where=text("submitted_at IS NULL")),
    )

    id: Mapped[int] = mapped_column(primary_key=True)
    assignment_id: Mapped[int] = mapped_column(ForeignKey("assignments.id", ondelete="CASCADE"), index=True)
    student_id: Mapped[int] = mapped_column(ForeignKey("users.id", ondelete="CASCADE"), index=True)
    started_at: Mapped[datetime] = mapped_column(DateTime(timezone=True))
    deadline_at: Mapped[datetime] = mapped_column(DateTime(timezone=True))
    submitted_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True))
    auto_submitted: Mapped[bool] = mapped_column(default=False)
    question_order: Mapped[list[int]] = mapped_column(JSON)
    choice_order: Mapped[dict[str, list[int]]] = mapped_column(JSON)
    score: Mapped[Decimal | None] = mapped_column(Numeric(6, 2))
    # Phiên đăng nhập đang làm bài, để ghi nhận khi bài được mở tiếp ở thiết bị khác.
    session_id: Mapped[int | None] = mapped_column(ForeignKey("user_sessions.id", ondelete="SET NULL"))

    assignment: Mapped[Assignment] = relationship()
    student: Mapped[User] = relationship()
    answers: Mapped[list["Answer"]] = relationship(cascade="all, delete-orphan", lazy="selectin")
    events: Mapped[list["ProctorEvent"]] = relationship(
        cascade="all, delete-orphan", order_by="ProctorEvent.at", lazy="selectin"
    )
    appeals: Mapped[list["Appeal"]] = relationship(back_populates="attempt", cascade="all, delete-orphan")


class Answer(Base):
    """Câu trả lời của sinh viên. Câu tự luận đi qua các trạng thái chấm."""

    __tablename__ = "answers"
    __table_args__ = (
        CheckConstraint(
            "grade_status IN ('auto', 'waiting_ai', 'needs_review', 'reviewed')", name="ck_answers_status"
        ),
        CheckConstraint("points >= 0", name="ck_answers_points"),
        Index("ix_answers_question_id", "question_id"),
        # Hàng đợi chấm: chỉ chứa câu chưa chấm xong.
        Index(
            "ix_answers_queue",
            "grade_status",
            "saved_at",
            postgresql_where=text("grade_status IN ('waiting_ai', 'needs_review')"),
        ),
    )

    attempt_id: Mapped[int] = mapped_column(ForeignKey("attempts.id", ondelete="CASCADE"), primary_key=True)
    question_id: Mapped[int] = mapped_column(ForeignKey("questions.id"), primary_key=True)
    choice_ids: Mapped[list[int]] = mapped_column(JSON, default=list)
    text: Mapped[str] = mapped_column(Text, default="", server_default="")
    saved_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), server_default=func.now())
    points: Mapped[Decimal | None] = mapped_column(Numeric(5, 2))
    grade_status: Mapped[str] = mapped_column(String(15), default="auto")
    feedback: Mapped[str] = mapped_column(Text, default="", server_default="")
    ai_points: Mapped[Decimal | None] = mapped_column(Numeric(5, 2))
    ai_feedback: Mapped[str] = mapped_column(Text, default="", server_default="")
    ai_error: Mapped[str] = mapped_column(Text, default="", server_default="")


class ProctorEvent(Base):
    __tablename__ = "proctor_events"

    id: Mapped[int] = mapped_column(primary_key=True)
    attempt_id: Mapped[int] = mapped_column(ForeignKey("attempts.id", ondelete="CASCADE"), index=True)
    kind: Mapped[str] = mapped_column(String(20))
    detail: Mapped[str] = mapped_column(String(200), default="")
    at: Mapped[datetime] = mapped_column(DateTime(timezone=True))


class Appeal(Base):
    """Yêu cầu phúc khảo một câu trong bài đã công bố điểm. Mỗi câu chỉ được gửi một lần."""

    __tablename__ = "appeals"
    __table_args__ = (
        UniqueConstraint("attempt_id", "question_id", name="uq_appeal_attempt_question"),
        CheckConstraint("status IN ('open', 'resolved')", name="ck_appeals_status"),
        Index("ix_appeals_question_id", "question_id"),
    )

    id: Mapped[int] = mapped_column(primary_key=True)
    attempt_id: Mapped[int] = mapped_column(ForeignKey("attempts.id", ondelete="CASCADE"), index=True)
    question_id: Mapped[int] = mapped_column(ForeignKey("questions.id"))
    status: Mapped[str] = mapped_column(String(10), default="open")
    reason: Mapped[str] = mapped_column(Text)
    reply: Mapped[str] = mapped_column(Text, default="", server_default="")
    old_points: Mapped[Decimal] = mapped_column(Numeric(5, 2))
    new_points: Mapped[Decimal | None] = mapped_column(Numeric(5, 2))
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True))
    resolved_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True))

    attempt: Mapped[Attempt] = relationship(back_populates="appeals")


class IntegrityReview(Base):
    """Kết luận của giảng viên về một cảnh báo: cặp bài giống nhau (hai bài) hoặc rời trang nhiều (một bài)."""

    __tablename__ = "integrity_reviews"
    __table_args__ = (
        CheckConstraint("verdict IN ('cleared', 'confirmed')", name="ck_integrity_verdict"),
        CheckConstraint("second_id IS NULL OR first_id < second_id", name="ck_integrity_order"),
        Index("ix_integrity_reviews_pair", "first_id", "second_id"),
    )

    id: Mapped[int] = mapped_column(primary_key=True)
    assignment_id: Mapped[int] = mapped_column(ForeignKey("assignments.id", ondelete="CASCADE"), index=True)
    first_id: Mapped[int] = mapped_column(ForeignKey("attempts.id", ondelete="CASCADE"))
    second_id: Mapped[int | None] = mapped_column(ForeignKey("attempts.id", ondelete="CASCADE"), index=True)
    verdict: Mapped[str] = mapped_column(String(10))
    note: Mapped[str] = mapped_column(Text, default="", server_default="")
    reviewer_id: Mapped[int | None] = mapped_column(ForeignKey("users.id", ondelete="SET NULL"))
    at: Mapped[datetime] = mapped_column(DateTime(timezone=True))


class CourseDocument(Base):
    """Tài liệu học phần giảng viên nạp vào để AI tham khảo khi chấm và soạn câu hỏi."""

    __tablename__ = "course_documents"

    id: Mapped[int] = mapped_column(primary_key=True)
    course_id: Mapped[int] = mapped_column(ForeignKey("courses.id", ondelete="CASCADE"), index=True)
    filename: Mapped[str] = mapped_column(String(255))
    char_count: Mapped[int]
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), server_default=func.now())

    chunks: Mapped[list["DocumentChunk"]] = relationship(cascade="all, delete-orphan")


class DocumentChunk(Base):
    __tablename__ = "document_chunks"

    id: Mapped[int] = mapped_column(primary_key=True)
    document_id: Mapped[int] = mapped_column(ForeignKey("course_documents.id", ondelete="CASCADE"), index=True)
    course_id: Mapped[int] = mapped_column(ForeignKey("courses.id", ondelete="CASCADE"), index=True)
    position: Mapped[int]
    content: Mapped[str] = mapped_column(Text)
