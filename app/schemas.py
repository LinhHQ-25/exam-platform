from datetime import datetime
from decimal import Decimal
from typing import Literal

from pydantic import BaseModel, ConfigDict, EmailStr, Field

from app.api import Id, Input


STUDENT_CODE = r"^\s*[A-Za-z0-9][A-Za-z0-9.\-]{3,19}\s*$"


Role = Literal["teacher", "student"]
QuestionKind = Literal["single", "multiple", "essay"]
GradeStatus = Literal["auto", "waiting_ai", "needs_review", "reviewed"]


class RegisterRequest(Input):
    full_name: str = Field(min_length=2, max_length=100)
    email: EmailStr
    password: str = Field(min_length=8, max_length=128)
    role: Role = "student"
    teacher_code: str | None = Field(default=None, max_length=200)
    student_code: str | None = Field(default=None, pattern=STUDENT_CODE)


class ProfileUpdate(Input):
    full_name: str | None = Field(default=None, min_length=2, max_length=100)
    student_code: str | None = Field(default=None, pattern=STUDENT_CODE)


class ChangePasswordRequest(Input):
    current_password: str = Field(max_length=128)
    new_password: str = Field(min_length=8, max_length=128)


class ForgotPasswordRequest(Input):
    email: EmailStr


class ResetPasswordRequest(Input):
    token: str = Field(min_length=20, max_length=100)
    new_password: str = Field(min_length=8, max_length=128)


class UserResponse(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    full_name: str
    email: str
    role: Role
    student_code: str


class TokenResponse(BaseModel):
    access_token: str
    token_type: str = "bearer"


class CurrentSession(BaseModel):
    user: UserResponse | None


class SessionOut(BaseModel):
    id: int
    created_at: datetime
    last_seen_at: datetime
    user_agent: str
    ip: str
    current: bool


class HistoryDetail(BaseModel):
    position: int | None = None
    old: Decimal | None = None
    new: Decimal | None = None
    ai: Decimal | None = None


class HistoryEntry(BaseModel):
    at: datetime
    actor: str
    action: Literal["graded", "ai_requested", "appeal_resolved", "key_changed"]
    detail: HistoryDetail


TERM = Field(ge=1, le=3)
SCHOOL_YEAR = Field(pattern=r"^\d{4}-\d{4}$")


class ClassCreate(Input):
    name: str = Field(min_length=1, max_length=100)
    course_id: Id | None = None
    term: int = TERM
    school_year: str = SCHOOL_YEAR


class ClassUpdate(Input):
    name: str | None = Field(default=None, min_length=1, max_length=100)
    course_id: Id | None = None
    term: int | None = Field(default=None, ge=1, le=3)
    school_year: str | None = Field(default=None, pattern=r"^\d{4}-\d{4}$")


class JoinRequest(Input):
    code: str = Field(min_length=4, max_length=10)


class MemberResponse(BaseModel):
    id: int
    full_name: str
    email: str | None = None
    student_code: str | None = None
    joined_at: datetime


class ClassSummary(BaseModel):
    id: int
    name: str
    course_id: int | None
    course_name: str | None
    course_code: str | None
    term: int
    school_year: str
    teacher_name: str
    student_count: int
    code: str | None = None
    created_at: datetime


class ClassDetail(ClassSummary):
    members: list[MemberResponse]


# ---------- Học phần ----------


class CourseCreate(Input):
    name: str = Field(min_length=2, max_length=150)
    code: str = Field(default="", max_length=20)


class CourseUpdate(Input):
    name: str | None = Field(default=None, min_length=2, max_length=150)
    code: str | None = Field(default=None, max_length=20)


class CourseResponse(BaseModel):
    id: int
    name: str
    code: str
    question_count: int
    exam_count: int
    document_count: int
    class_count: int
    created_at: datetime


# ---------- Câu hỏi ----------


class ChoiceIn(Input):
    id: Id | None = None  # phương án đã có; bỏ trống nếu là phương án mới
    content: str = Field(min_length=1, max_length=2000)
    is_correct: bool = False


class QuestionIn(Input):
    kind: QuestionKind
    chapter: str = Field(default="", max_length=150)
    difficulty: int = Field(default=2, ge=1, le=3)
    content: str = Field(min_length=1, max_length=10000)
    explanation: str = Field(default="", max_length=10000)
    rubric: str = Field(default="", max_length=10000)
    choices: list[ChoiceIn] = Field(default_factory=list, max_length=8)


class ChoiceOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    content: str
    is_correct: bool


class QuestionOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    course_id: int
    kind: QuestionKind
    chapter: str
    difficulty: int
    content: str
    explanation: str
    rubric: str
    archived: bool
    choices: list[ChoiceOut]
    used_in_exams: int = 0
    regraded: int = 0  # số bài được chấm lại sau khi đổi đáp án
    updated_at: datetime


class ImportResult(BaseModel):
    created: int


class GenerateRequest(Input):
    chapter: str = Field(default="", max_length=150)
    topic: str = Field(default="", max_length=500)
    kind: QuestionKind = "single"
    difficulty: int = Field(default=2, ge=1, le=3)
    count: int = Field(default=5, ge=1, le=10)


# ---------- Đề thi ----------


class ExamItemIn(Input):
    question_id: Id
    points: Decimal = Field(gt=0, le=100, decimal_places=2)


class ExamIn(Input):
    title: str = Field(min_length=2, max_length=200)
    description: str = Field(default="", max_length=2000)
    items: list[ExamItemIn] = Field(min_length=1, max_length=200)


class ExamItemOut(BaseModel):
    question: QuestionOut
    points: Decimal


class ExamSummary(BaseModel):
    id: int
    course_id: int
    course_name: str
    title: str
    description: str
    question_count: int
    essay_count: int
    total_points: Decimal
    assignment_count: int
    updated_at: datetime


class ExamDetail(ExamSummary):
    items: list[ExamItemOut]
    locked: bool


class PickRule(Input):
    chapter: str | None = None
    difficulty: int | None = Field(default=None, ge=1, le=3)
    kind: QuestionKind | None = None
    count: int = Field(ge=1, le=100)


class PickRequest(Input):
    rules: list[PickRule] = Field(min_length=1, max_length=20)
    exclude: list[Id] = Field(default_factory=list, max_length=1000)


class PickResult(BaseModel):
    question_ids: list[int]
    shortages: list[str]


# ---------- Bài giao ----------

ShowResult = Literal["after_submit", "after_close", "never"]


class AssignmentIn(Input):
    exam_id: Id
    class_id: Id
    title: str | None = Field(default=None, max_length=200)
    opens_at: datetime
    closes_at: datetime
    duration_minutes: int = Field(ge=1, le=600)
    shuffle_questions: bool = True
    shuffle_choices: bool = True
    show_result: ShowResult = "after_close"
    proctoring: bool = False
    open_book: bool = False
    allow_review: bool = False


class AssignmentUpdate(Input):
    title: str | None = Field(default=None, min_length=2, max_length=200)
    opens_at: datetime | None = None
    closes_at: datetime | None = None
    duration_minutes: int | None = Field(default=None, ge=1, le=600)
    shuffle_questions: bool | None = None
    shuffle_choices: bool | None = None
    show_result: ShowResult | None = None
    proctoring: bool | None = None
    open_book: bool | None = None
    allow_review: bool | None = None


class AssignmentOut(BaseModel):
    id: int
    exam_id: int
    class_id: int
    class_name: str
    course_name: str | None
    title: str
    opens_at: datetime
    closes_at: datetime
    duration_minutes: int
    shuffle_questions: bool
    shuffle_choices: bool
    show_result: ShowResult
    proctoring: bool
    open_book: bool
    allow_review: bool
    question_count: int
    total_points: Decimal
    state: Literal["upcoming", "open", "closed"]
    # Thống kê cho giảng viên
    student_count: int | None = None
    started_count: int | None = None
    submitted_count: int | None = None
    pending_review: int | None = None
    open_appeals: int | None = None
    average_score: Decimal | None = None
    # Trạng thái riêng của sinh viên
    my_status: Literal["not_started", "in_progress", "submitted", "missed"] | None = None
    my_attempt_id: int | None = None
    my_score: Decimal | None = None


# ---------- Phúc khảo ----------


class AppealIn(Input):
    question_id: Id
    reason: str = Field(min_length=10, max_length=2000)


class AppealResolve(Input):
    points: Decimal = Field(ge=0, le=100, decimal_places=2)
    reply: str = Field(min_length=5, max_length=2000)


class AppealBrief(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    status: Literal["open", "resolved"]
    reason: str
    reply: str
    old_points: Decimal
    new_points: Decimal | None
    created_at: datetime
    resolved_at: datetime | None


class AppealOut(AppealBrief):
    attempt_id: int
    assignment_id: int
    assignment_title: str
    class_name: str
    student_name: str
    position: int
    question_content: str
    kind: QuestionKind
    max_points: Decimal


# ---------- Làm bài ----------


class AttemptChoice(BaseModel):
    id: int
    content: str


class AttemptQuestion(BaseModel):
    id: int
    kind: QuestionKind
    content: str
    points: Decimal
    choices: list[AttemptChoice]


class SavedAnswer(BaseModel):
    question_id: int
    choice_ids: list[int]
    text: str


class AttemptOut(BaseModel):
    id: int
    assignment_id: int
    title: str
    class_name: str
    started_at: datetime
    deadline_at: datetime
    submitted_at: datetime | None
    server_time: datetime
    proctoring: bool
    open_book: bool
    questions: list[AttemptQuestion]
    answers: list[SavedAnswer]


class AnswerIn(Input):
    choice_ids: list[Id] = Field(default_factory=list, max_length=8)
    text: str = Field(default="", max_length=20000)


ReportedEvent = Literal[
    "no_face", "multi_face", "phone", "book", "tab_hidden", "fullscreen_exit", "camera_off", "paste"
]
# "new_device" do máy chủ tự ghi, trình duyệt không gửi được.
EventKind = Literal[ReportedEvent, "new_device"]


class EventIn(Input):
    kind: ReportedEvent
    detail: str = Field(default="", max_length=200)


class EventOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    kind: EventKind
    detail: str
    at: datetime


class ResultQuestion(BaseModel):
    id: int
    kind: QuestionKind
    content: str
    points: Decimal
    choices: list[ChoiceOut] | None
    choice_ids: list[int]
    text: str
    earned: Decimal | None
    grade_status: GradeStatus
    feedback: str
    explanation: str | None
    appeal: AppealBrief | None = None


class AttemptResult(BaseModel):
    attempt_id: int
    title: str
    submitted_at: datetime | None
    auto_submitted: bool
    score: Decimal | None
    total_points: Decimal
    score10: Decimal | None
    pending: int
    details_visible: bool
    questions: list[ResultQuestion]


# ---------- Giảng viên xem và chấm ----------


class RosterRow(BaseModel):
    student_id: int
    full_name: str
    student_code: str
    email: str
    status: Literal["not_started", "in_progress", "submitted"]
    attempt_id: int | None
    started_at: datetime | None
    submitted_at: datetime | None
    answered: int
    total: int
    score: Decimal | None
    score10: Decimal | None
    pending: int
    event_count: int
    last_event: EventKind | None


class ReviewAnswer(BaseModel):
    question_id: int
    position: int
    kind: QuestionKind
    content: str
    points: Decimal
    choices: list[ChoiceOut]
    rubric: str
    explanation: str
    choice_ids: list[int]
    text: str
    earned: Decimal | None
    grade_status: GradeStatus
    feedback: str
    ai_points: Decimal | None
    ai_feedback: str
    ai_error: str
    appeal: AppealBrief | None = None


class AttemptReview(BaseModel):
    attempt_id: int
    assignment_id: int
    assignment_title: str
    class_name: str
    student_name: str
    student_email: str
    student_code: str
    started_at: datetime
    submitted_at: datetime | None
    auto_submitted: bool
    score: Decimal | None
    total_points: Decimal
    answers: list[ReviewAnswer]
    events: list[EventOut]


class GradeIn(Input):
    points: Decimal = Field(ge=0, le=100, decimal_places=2)
    feedback: str = Field(default="", max_length=5000)


# ---------- Phân tích đề ----------


class ChoiceStat(BaseModel):
    id: int
    content: str
    is_correct: bool
    count: int


class QuestionFlag(BaseModel):
    code: Literal["negative", "distractor", "hard", "easy", "weak"]
    text: str


class QuestionStat(BaseModel):
    question_id: int
    position: int
    kind: QuestionKind
    chapter: str
    difficulty: int
    content: str
    points: Decimal
    answered: int  # số bài đã có điểm cho câu này
    blank: int
    ease: float | None  # tỉ lệ điểm trung bình trên điểm tối đa, 0 đến 1
    discrimination: float | None  # nhóm điểm cao trừ nhóm điểm thấp, -1 đến 1
    choices: list[ChoiceStat]
    flags: list[QuestionFlag]


class ChapterStat(BaseModel):
    chapter: str
    question_count: int
    ease: float


class AssignmentStats(BaseModel):
    submitted: int
    scored: int
    min_for_discrimination: int
    mean: float | None
    median: float | None
    deviation: float | None
    lowest: float | None
    highest: float | None
    pass_mark: float
    pass_count: int
    reliability: float | None
    average_minutes: float | None
    histogram: list[int]
    chapters: list[ChapterStat]
    questions: list[QuestionStat]


# ---------- Đối chiếu bài làm ----------

Verdict = Literal["cleared", "confirmed"]


class IntegrityPerson(BaseModel):
    attempt_id: int
    full_name: str
    student_code: str
    score10: Decimal | None
    started_at: datetime
    submitted_at: datetime


class IntegrityVerdict(BaseModel):
    verdict: Verdict
    note: str
    at: datetime


class SimilarPair(BaseModel):
    first: IntegrityPerson
    second: IntegrityPerson
    level: Literal["strong", "watch"]
    shared: int
    same: int
    same_wrong: int
    expected: float
    adjusted: float  # xác suất cả phòng thi có dù chỉ một cặp giống nhau tới mức này do trùng hợp
    review: IntegrityVerdict | None


class LeaveRow(BaseModel):
    person: IntegrityPerson
    leaves: int
    away_seconds: int
    checked: int
    right: int
    expected: float
    unusual: bool  # làm đúng ngay sau khi quay lại nhiều hơn hẳn mức kỳ vọng
    review: IntegrityVerdict | None


class IntegrityReport(BaseModel):
    ready: bool  # đủ dữ liệu để so bài
    submitted: int
    items: int
    min_people: int
    min_items: int
    compared: int
    pairs: list[SimilarPair]
    leaves: list[LeaveRow]


class IntegrityReviewIn(Input):
    first_id: Id
    second_id: Id | None = None
    verdict: Verdict | None  # None là bỏ kết luận cũ
    note: str = Field(default="", max_length=1000)


class ComparedAnswer(BaseModel):
    question_id: int
    position: int
    content: str
    choices: list[ChoiceOut]
    first: list[int]
    second: list[int]
    same: bool
    same_wrong: bool
    picked_share: float  # tỉ lệ người trong lớp chọn giống bài thứ nhất ở câu này


class ComparedAttempts(BaseModel):
    first: IntegrityPerson
    second: IntegrityPerson
    review: IntegrityVerdict | None
    answers: list[ComparedAnswer]


# ---------- Thông báo ----------


class Notice(BaseModel):
    id: str
    kind: Literal["assignment", "score", "appeal", "review", "closed"]
    title: str
    detail: str
    to: str
    at: datetime


# ---------- Tài liệu và AI ----------


class DocumentOut(BaseModel):
    id: int
    filename: str
    char_count: int
    chunk_count: int
    created_at: datetime


class AIStatus(BaseModel):
    enabled: bool
    provider: str | None
    model: str | None


class ReviewSet(BaseModel):
    assignment_id: int
    title: str
    class_name: str
    course_name: str | None
    closed_at: datetime
    question_count: int


class ReviewQuestion(BaseModel):
    id: int
    kind: QuestionKind
    content: str
    choices: list[ChoiceOut]
    explanation: str


class ReviewSetDetail(ReviewSet):
    questions: list[ReviewQuestion]


# ---------- Trang công khai ----------


class SiteInfo(BaseModel):
    """Thông tin cho khách chưa đăng nhập; các con số đếm trực tiếp từ database."""

    teachers: int
    students: int
    classes: int
    submissions: int
    mail: bool  # máy chủ gửi được thư đặt lại mật khẩu


class SampleQuestion(BaseModel):
    text: str
    options: list[str]
    answers: list[int]  # vị trí các đáp án đúng
    explanation: str


class SampleSummary(BaseModel):
    slug: str
    title: str
    course: str
    symbol: str
    description: str
    minutes: int
    question_count: int
    has_multiple: bool


class SampleDetail(SampleSummary):
    questions: list[SampleQuestion]


class SampleResultIn(Input):
    quick: bool = False
    # Vị trí câu trong đề và các phương án đã chọn; câu bỏ trống gửi danh sách rỗng.
    picks: dict[int, list[int]] = Field(min_length=1, max_length=100)


class SampleResultOut(BaseModel):
    correct: int
    total: int
    score10: Decimal
    spread: list[int]  # số lượt làm rơi vào từng khoảng điểm: 0–3, 4–5, 6–7, 8–9, 10
    taken: int
