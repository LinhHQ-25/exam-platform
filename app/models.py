from datetime import datetime, timezone
from decimal import Decimal

from sqlalchemy import (
    JSON,
    CheckConstraint,
    ForeignKey,
    Index,
    LargeBinary,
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
    __table_args__ = (CheckConstraint("role IN ('teacher', 'student', 'tutor', 'admin')", name="ck_users_role"),)

    id: Mapped[int] = mapped_column(primary_key=True)
    full_name: Mapped[str] = mapped_column(String(100))
    email: Mapped[str] = mapped_column(String(255), unique=True)
    password_hash: Mapped[str] = mapped_column(String(255))
    # teacher: giảng viên đã được xác nhận; tutor: người dạy ngoài, chỉ dùng phần Kiểm tra nhanh.
    role: Mapped[str] = mapped_column(String(10))
    # Mã số sinh viên do người dùng tự khai nên không ép duy nhất: người khai nhầm (hoặc cố tình)
    # không được chặn người có mã thật. Giảng viên nhìn thấy mã trong danh sách lớp để đối chiếu.
    student_code: Mapped[str] = mapped_column(String(20), default="", server_default="")
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), server_default=func.now())
    # Tài khoản bị khoá thì không đăng nhập được và mọi phiên đang mở mất hiệu lực; dữ liệu vẫn giữ nguyên.
    locked_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True))
    # Lúc chủ tài khoản nhập đúng mã gửi trong thư, tức là chắc chắn đọc được hộp thư này.
    email_verified_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True))
    # Đăng ký lúc máy chủ có gửi thư: chưa nhập mã thì chưa đăng nhập được. Tài khoản có từ trước không bị chặn.
    must_verify: Mapped[bool] = mapped_column(default=False, server_default="false")

    second_factor: Mapped["SecondFactor | None"] = relationship(cascade="all, delete-orphan", passive_deletes=True)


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
    """Đường dẫn đặt lại mật khẩu do quản trị viên cấp, dùng một lần. Người dùng tự làm thì nhận mã qua thư."""

    __tablename__ = "password_resets"

    id: Mapped[int] = mapped_column(primary_key=True)
    user_id: Mapped[int] = mapped_column(ForeignKey("users.id", ondelete="CASCADE"), index=True)
    token_hash: Mapped[str] = mapped_column(String(64), unique=True)
    expires_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), index=True)

    user: Mapped[User] = relationship()


class EmailCode(Base):
    """Mã sáu số gửi qua thư. Mỗi người mỗi việc chỉ có một mã còn hiệu lực; sai quá vài lần thì mã đó bị bỏ."""

    __tablename__ = "email_codes"
    __table_args__ = (
        CheckConstraint("purpose IN ('verify', 'change', 'reset')", name="ck_email_codes_purpose"),
        UniqueConstraint("user_id", "purpose", name="uq_email_codes_user_purpose"),
    )

    id: Mapped[int] = mapped_column(primary_key=True)
    user_id: Mapped[int] = mapped_column(ForeignKey("users.id", ondelete="CASCADE"))
    purpose: Mapped[str] = mapped_column(String(10))
    email: Mapped[str] = mapped_column(String(255))  # nơi nhận; khi đổi email thì là địa chỉ mới
    code_hash: Mapped[str] = mapped_column(String(64))
    tries: Mapped[int] = mapped_column(default=0, server_default="0")
    expires_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), index=True)

    user: Mapped[User] = relationship()


class SecondFactor(Base):
    """Xác thực hai lớp bằng ứng dụng tạo mã (TOTP). Khoá không nằm trong database: nó được tính từ `salt` và
    SECRET_KEY, nên người lấy được bản sao database vẫn không tạo ra được mã."""

    __tablename__ = "second_factors"

    user_id: Mapped[int] = mapped_column(ForeignKey("users.id", ondelete="CASCADE"), primary_key=True)
    salt: Mapped[str] = mapped_column(String(64))
    confirmed_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True))  # trống khi mới quét mã, chưa bật
    last_step: Mapped[int] = mapped_column(default=0, server_default="0")  # mỗi mã chỉ dùng được một lần
    recovery: Mapped[list[str]] = mapped_column(JSON, default=list)  # mã băm của các mã khôi phục chưa dùng


class Picture(Base):
    """Hình trong câu hỏi. Khoá là chuỗi ngẫu nhiên 128 bit, ai biết địa chỉ mới xem được."""

    __tablename__ = "pictures"
    __table_args__ = (Index("ix_pictures_owner", "owner_id", "digest"),)

    id: Mapped[str] = mapped_column(String(32), primary_key=True)
    owner_id: Mapped[int] = mapped_column(ForeignKey("users.id", ondelete="CASCADE"))
    media_type: Mapped[str] = mapped_column(String(20))
    width: Mapped[int]
    height: Mapped[int]
    size: Mapped[int]
    digest: Mapped[str] = mapped_column(String(64))
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), index=True)
    content: Mapped[bytes] = mapped_column(LargeBinary, deferred=True)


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
    # Lớp đã xong học kỳ: ẩn khỏi các danh sách đang dùng, không nhận thêm sinh viên, dữ liệu giữ nguyên.
    archived_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True))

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
    images: Mapped[list[str]] = mapped_column(JSON, default=list, server_default="[]")  # khoá trong bảng pictures
    archived: Mapped[bool] = mapped_column(default=False, server_default="false")
    # Nằm trong kho ôn tập: sinh viên lớp học phần được làm và xem đáp án bao nhiêu lần cũng được.
    practice: Mapped[bool] = mapped_column(default=False, server_default="false")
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


class PracticeRecord(Base):
    """Sinh viên đã ôn một câu trong kho ôn tập mấy lần, đúng mấy lần. Không dính tới điểm của lớp."""

    __tablename__ = "practice_records"
    __table_args__ = (Index("ix_practice_records_question_id", "question_id"),)

    student_id: Mapped[int] = mapped_column(ForeignKey("users.id", ondelete="CASCADE"), primary_key=True)
    question_id: Mapped[int] = mapped_column(ForeignKey("questions.id", ondelete="CASCADE"), primary_key=True)
    seen: Mapped[int] = mapped_column(default=1)
    right: Mapped[int] = mapped_column(default=0)
    # Lần đầu làm đúng hay sai mới phản ánh câu khó hay dễ; các lần sau người ta đã biết đáp án.
    first_right: Mapped[bool]
    last_right: Mapped[bool]
    last_at: Mapped[datetime] = mapped_column(DateTime(timezone=True))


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
        CheckConstraint("appeal_days >= 0", name="ck_assignments_appeal_days"),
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
    # Câu tự luận được nộp bằng ảnh chụp bài viết trên giấy.
    allow_photos: Mapped[bool] = mapped_column(default=False, server_default="false")
    appeal_days: Mapped[int] = mapped_column(default=7, server_default="7")  # 0 là không nhận phúc khảo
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
    extra_minutes: Mapped[int] = mapped_column(default=0, server_default="0")  # giảng viên cộng riêng cho người này
    question_order: Mapped[list[int]] = mapped_column(JSON)
    choice_order: Mapped[dict[str, list[int]]] = mapped_column(JSON)
    score: Mapped[Decimal | None] = mapped_column(Numeric(6, 2))
    # Lúc câu cuối cùng của bài có điểm. Trống khi còn câu tự luận chờ duyệt.
    scored_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True))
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
    # Số ảnh bài viết tay của câu này. Ghi cùng giao dịch với bảng answer_photos, để danh sách lớp không phải đếm lại ảnh.
    photo_count: Mapped[int] = mapped_column(default=0, server_default="0")
    # Chữ AI đọc được từ ảnh bài viết tay, để giảng viên đối chiếu với ảnh trước khi duyệt điểm.
    transcript: Mapped[str] = mapped_column(Text, default="", server_default="")

    @property
    def is_empty(self) -> bool:
        return not (self.choice_ids or (self.text or "").strip() or self.photo_count)


class AnswerPhoto(Base):
    """Ảnh chụp một trang bài viết tay của câu tự luận. Chỉ chủ bài làm và giảng viên của lớp xem được."""

    __tablename__ = "answer_photos"
    __table_args__ = (Index("ix_answer_photos_answer", "attempt_id", "question_id", "position"),)

    id: Mapped[str] = mapped_column(String(32), primary_key=True)
    attempt_id: Mapped[int] = mapped_column(ForeignKey("attempts.id", ondelete="CASCADE"))
    question_id: Mapped[int] = mapped_column(ForeignKey("questions.id"))
    position: Mapped[int]
    media_type: Mapped[str] = mapped_column(String(20))
    width: Mapped[int]
    height: Mapped[int]
    size: Mapped[int]
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True))
    content: Mapped[bytes] = mapped_column(LargeBinary, deferred=True)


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


class TeacherRequest(Base):
    """Yêu cầu xác nhận là giảng viên của người chưa có mã, kèm minh chứng để quản trị viên duyệt."""

    __tablename__ = "teacher_requests"
    __table_args__ = (
        CheckConstraint("status IN ('open', 'approved', 'rejected')", name="ck_teacher_requests_status"),
        # Mỗi người chỉ có một yêu cầu đang chờ.
        Index(
            "uq_teacher_requests_open",
            "user_id",
            unique=True,
            postgresql_where=text("status = 'open'"),
            sqlite_where=text("status = 'open'"),
        ),
        Index("ix_teacher_requests_status", "status", "created_at"),
    )

    id: Mapped[int] = mapped_column(primary_key=True)
    user_id: Mapped[int] = mapped_column(ForeignKey("users.id", ondelete="CASCADE"), index=True)
    status: Mapped[str] = mapped_column(String(10), default="open")
    workplace: Mapped[str] = mapped_column(String(200))
    note: Mapped[str] = mapped_column(String(1000), default="", server_default="")
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True))
    decided_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True))
    reviewer_id: Mapped[int | None] = mapped_column(ForeignKey("users.id", ondelete="SET NULL"))
    reason: Mapped[str] = mapped_column(String(500), default="", server_default="")

    user: Mapped[User] = relationship(foreign_keys=[user_id])
    proofs: Mapped[list["TeacherProof"]] = relationship(cascade="all, delete-orphan", order_by="TeacherProof.id")


class TeacherProof(Base):
    """Tệp minh chứng. Là giấy tờ cá nhân nên chỉ quản trị viên xem được và tự xoá sau khi đã duyệt xong một thời gian."""

    __tablename__ = "teacher_proofs"

    id: Mapped[int] = mapped_column(primary_key=True)
    request_id: Mapped[int] = mapped_column(ForeignKey("teacher_requests.id", ondelete="CASCADE"), index=True)
    filename: Mapped[str] = mapped_column(String(255))
    media_type: Mapped[str] = mapped_column(String(30))
    size: Mapped[int]
    content: Mapped[bytes] = mapped_column(LargeBinary, deferred=True)


class QuickTest(Base):
    """Bài kiểm tra nhanh: đề tự chứa câu hỏi, không gắn với học phần hay lớp nào. Học sinh vào bằng mã, không cần tài khoản."""

    __tablename__ = "quick_tests"
    __table_args__ = (
        CheckConstraint("mode IN ('together', 'anytime')", name="ck_quick_tests_mode"),
        CheckConstraint("state IN ('draft', 'open', 'running', 'ended')", name="ck_quick_tests_state"),
        CheckConstraint("show_result IN ('all', 'score', 'end')", name="ck_quick_tests_show"),
        CheckConstraint("duration_minutes > 0", name="ck_quick_tests_duration"),
        Index("ix_quick_tests_running", "ends_at", postgresql_where=text("state = 'running'")),
    )

    id: Mapped[int] = mapped_column(primary_key=True)
    owner_id: Mapped[int] = mapped_column(ForeignKey("users.id", ondelete="CASCADE"), index=True)
    code: Mapped[str] = mapped_column(String(6), unique=True)
    title: Mapped[str] = mapped_column(String(200))
    # together: vào phòng chờ rồi cả nhóm cùng bắt đầu; anytime: ai vào thì đồng hồ của người đó chạy.
    mode: Mapped[str] = mapped_column(String(10), default="together")
    duration_minutes: Mapped[int]
    shuffle: Mapped[bool] = mapped_column(default=True)
    show_result: Mapped[str] = mapped_column(String(10), default="score")
    # Danh sách tên cho trước; để trống thì học sinh tự nhập tên.
    roster: Mapped[list[str]] = mapped_column(JSON, default=list)
    # [{"id", "kind", "text", "images", "options", "answers", "accepts", "explanation"}]; phương án đánh số từ 1; luôn đọc trọn cả đề nên không tách bảng.
    questions: Mapped[list[dict]] = mapped_column(JSON, default=list)
    state: Mapped[str] = mapped_column(String(10), default="draft")
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True))
    updated_at: Mapped[datetime] = mapped_column(DateTime(timezone=True))
    started_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True))
    ends_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True))
    ended_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True))

    owner: Mapped[User] = relationship()


class QuickEntry(Base):
    """Một học sinh trong một bài kiểm tra nhanh. Chỉ giữ tên và bài làm, không có email hay mật khẩu."""

    __tablename__ = "quick_entries"
    __table_args__ = (
        UniqueConstraint("test_id", "name_key", name="uq_quick_entries_name"),
        CheckConstraint("score >= 0 AND score <= 10", name="ck_quick_entries_score"),
        Index("ix_quick_entries_open", "deadline_at", postgresql_where=text("submitted_at IS NULL")),
    )

    id: Mapped[int] = mapped_column(primary_key=True)
    test_id: Mapped[int] = mapped_column(ForeignKey("quick_tests.id", ondelete="CASCADE"), index=True)
    name: Mapped[str] = mapped_column(String(80))
    name_key: Mapped[str] = mapped_column(String(80))
    # Mã băm của vé trong cookie. Trống nghĩa là người dạy đã cho phép vào lại từ máy khác.
    token_hash: Mapped[str | None] = mapped_column(String(64), unique=True)
    joined_at: Mapped[datetime] = mapped_column(DateTime(timezone=True))
    started_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True))
    deadline_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True))
    submitted_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True))
    auto_submitted: Mapped[bool] = mapped_column(default=False)
    question_order: Mapped[list[int]] = mapped_column(JSON, default=list)
    choice_order: Mapped[dict[str, list[int]]] = mapped_column(JSON, default=dict)
    answers: Mapped[dict[str, dict]] = mapped_column(JSON, default=dict)
    correct: Mapped[int | None]
    score: Mapped[Decimal | None] = mapped_column(Numeric(4, 2))
    leaves: Mapped[int] = mapped_column(default=0, server_default="0")

    test: Mapped[QuickTest] = relationship()
