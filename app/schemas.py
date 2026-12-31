from datetime import datetime
from decimal import Decimal
from typing import Annotated, Literal

from pydantic import BaseModel, ConfigDict, EmailStr, Field

from app.api import Id, Input, Moment, Words


STUDENT_CODE = r"^\s*[A-Za-z0-9][A-Za-z0-9.\-]{3,19}\s*$"


Role = Literal["teacher", "student", "tutor", "admin"]
QuestionKind = Literal["single", "multiple", "essay"]
GradeStatus = Literal["auto", "waiting_ai", "needs_review", "reviewed"]


class RegisterRequest(Input):
    full_name: Words(2, 100)
    email: EmailStr
    password: str = Field(min_length=8, max_length=128)
    role: Literal["teacher", "student", "tutor"] = "student"  # tài khoản quản trị chỉ tạo được từ máy chủ
    teacher_code: str | None = Field(default=None, max_length=200)
    student_code: str | None = Field(default=None, pattern=STUDENT_CODE)


class ProfileUpdate(Input):
    full_name: Words(2, 100) | None = None
    student_code: str | None = Field(default=None, pattern=STUDENT_CODE)


class ChangePasswordRequest(Input):
    current_password: str = Field(max_length=128)
    new_password: str = Field(min_length=8, max_length=128)


class ForgotPasswordRequest(Input):
    email: EmailStr


SixDigits = Annotated[str, Field(pattern=r"^\s*\d{3}\s?\d{3}\s*$")]


class EmailCodeIn(Input):
    email: EmailStr
    code: SixDigits


class VerifyEmailIn(EmailCodeIn):
    password: str = Field(min_length=1, max_length=128, description="Mật khẩu vừa đặt khi đăng ký")


class ResetPasswordRequest(EmailCodeIn):
    new_password: str = Field(min_length=8, max_length=128)


class ResetByLinkRequest(Input):
    token: str = Field(min_length=20, max_length=100)
    new_password: str = Field(min_length=8, max_length=128)


class UserResponse(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    full_name: str
    email: str
    role: Role
    student_code: str
    email_verified_at: datetime | None = None


class EmailChangeIn(Input):
    email: EmailStr
    password: str = Field(max_length=128)


class ConfirmCodeIn(Input):
    purpose: Literal["verify", "change"]
    code: SixDigits


class RegisterOut(UserResponse):
    needs_code: bool  # còn phải nhập mã gửi trong thư


class TeacherCodeIn(Input):
    code: Words(1, 200)


class PasswordOnly(Input):
    password: str = Field(max_length=128)


class SecondFactorStatus(BaseModel):
    enabled: bool
    since: datetime | None
    recovery_left: int


class SecondFactorSetup(BaseModel):
    secret: str  # để gõ tay khi không quét được mã
    link: str  # nội dung mã QR


class SecondFactorCode(Input):
    code: str = Field(min_length=6, max_length=20)


class RecoveryCodes(BaseModel):
    codes: list[str]  # chỉ hiện một lần


class SecondFactorOff(PasswordOnly):
    code: str = Field(default="", max_length=20)


class CloseAccountIn(SecondFactorOff):
    pass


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
    minutes: int | None = None
    reason: str | None = None


class HistoryEntry(BaseModel):
    at: datetime
    actor: str
    action: Literal["graded", "ai_requested", "appeal_resolved", "key_changed", "attempt_extended", "attempt_reopened"]
    detail: HistoryDetail


TERM = Field(ge=1, le=3)
SCHOOL_YEAR = Field(pattern=r"^\d{4}-\d{4}$")


class ClassCreate(Input):
    name: Words(1, 100)
    course_id: Id | None = None
    term: int = TERM
    school_year: str = SCHOOL_YEAR


class ClassUpdate(Input):
    name: Words(1, 100) | None = None
    course_id: Id | None = None
    term: int | None = Field(default=None, ge=1, le=3)
    school_year: str | None = Field(default=None, pattern=r"^\d{4}-\d{4}$")
    archived: bool | None = None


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
    archived: bool


class ClassDetail(ClassSummary):
    members: list[MemberResponse]
    submission_count: int  # số bài đã nộp, sẽ mất theo khi xoá lớp


# ---------- Học phần ----------


class CourseCreate(Input):
    name: Words(2, 150)
    code: Words(0, 20) = ""


class CourseUpdate(Input):
    name: Words(2, 150) | None = None
    code: Words(0, 20) | None = None


class CourseResponse(BaseModel):
    id: int
    name: str
    code: str
    question_count: int
    exam_count: int
    document_count: int
    class_count: int
    created_at: datetime


# ---------- Hình trong câu hỏi ----------

PictureId = Annotated[str, Field(pattern=r"^[0-9a-f]{32}$")]


class PictureOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: str
    width: int
    height: int


# ---------- Câu hỏi ----------


class ChoiceIn(Input):
    id: Id | None = None  # phương án đã có; bỏ trống nếu là phương án mới
    content: str = Field(min_length=1, max_length=2000)
    is_correct: bool = False


class QuestionIn(Input):
    kind: QuestionKind
    chapter: Words(0, 150) = ""
    difficulty: int = Field(default=2, ge=1, le=3)
    content: Words(1, 10000)
    explanation: Words(0, 10000) = ""
    rubric: Words(0, 10000) = ""
    images: list[PictureId] = Field(default_factory=list, max_length=6)
    choices: list[ChoiceIn] = Field(default_factory=list, max_length=8)
    practice: bool | None = None  # đưa vào kho ôn tập; bỏ trống là giữ nguyên như đang có


class QuestionsIn(Input):
    questions: list[QuestionIn] = Field(min_length=1, max_length=200)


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
    images: list[str]
    archived: bool
    practice: bool  # đang nằm trong kho ôn tập
    choices: list[ChoiceOut]
    used_in_exams: int = 0
    regraded: int = 0  # số bài được chấm lại sau khi đổi đáp án
    updated_at: datetime


class ChapterCount(BaseModel):
    chapter: str  # rỗng là chưa ghi chương
    count: int


class QuestionFigures(BaseModel):
    total: int
    kinds: list[int]  # một đáp án, nhiều đáp án, tự luận
    difficulties: list[int]  # dễ, trung bình, khó
    chapters: list[ChapterCount]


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
    title: Words(2, 200)
    description: Words(0, 2000) = ""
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
    with_practice: bool = False  # lấy cả câu đang cho sinh viên ôn, tức là câu sinh viên đã xem được đáp án


class PickResult(BaseModel):
    question_ids: list[int]
    shortages: list[str]


# ---------- Bài giao ----------

ShowResult = Literal["after_submit", "after_close", "never"]


class AssignmentIn(Input):
    exam_id: Id
    class_id: Id
    title: Words(0, 200) | None = None
    opens_at: Moment
    closes_at: Moment
    duration_minutes: int = Field(ge=1, le=600)
    shuffle_questions: bool = True
    shuffle_choices: bool = True
    show_result: ShowResult = "after_close"
    proctoring: bool = False
    open_book: bool = False
    allow_review: bool = False
    allow_photos: bool = False  # câu tự luận nộp được bằng ảnh chụp bài viết tay
    appeal_days: int = Field(default=7, ge=0, le=60)


class AssignmentUpdate(Input):
    title: Words(2, 200) | None = None
    opens_at: Moment | None = None
    closes_at: Moment | None = None
    duration_minutes: int | None = Field(default=None, ge=1, le=600)
    shuffle_questions: bool | None = None
    shuffle_choices: bool | None = None
    show_result: ShowResult | None = None
    proctoring: bool | None = None
    open_book: bool | None = None
    allow_review: bool | None = None
    allow_photos: bool | None = None
    appeal_days: int | None = Field(default=None, ge=0, le=60)


class CloseIn(Input):
    collect: bool = False  # thu luôn bài của người đang làm


class ExtendIn(Input):
    minutes: int = Field(ge=1, le=120)


class ReopenIn(ExtendIn):
    reason: Words(5, 300)


class AssignmentOut(BaseModel):
    id: int
    exam_id: int
    class_id: int
    class_name: str
    course_id: int
    course_name: str | None
    title: str
    description: str  # lời dặn của giảng viên ghi trong đề
    opens_at: datetime
    closes_at: datetime
    duration_minutes: int
    shuffle_questions: bool
    shuffle_choices: bool
    show_result: ShowResult
    proctoring: bool
    open_book: bool
    allow_review: bool
    allow_photos: bool
    appeal_days: int
    question_count: int
    essay_count: int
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
    reason: Words(10, 2000)


class AppealResolve(Input):
    points: Decimal = Field(ge=0, le=100, decimal_places=2)
    reply: Words(5, 2000)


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
    images: list[str]
    points: Decimal
    choices: list[AttemptChoice]


class SavedAnswer(BaseModel):
    question_id: int
    choice_ids: list[int]
    text: str


class AnswerPhotoOut(BaseModel):
    """Một trang bài viết tay. Nội dung ảnh lấy riêng ở /attempts/{attempt_id}/photos/{id}."""

    model_config = ConfigDict(from_attributes=True)

    id: str
    question_id: int
    width: int
    height: int
    created_at: datetime


class PhotoLinkOut(BaseModel):
    """Đường dẫn để mở trên điện thoại, chỉ gửi được ảnh cho đúng một câu và hết hạn sau ít phút."""

    token: str
    expires_at: datetime
    server_time: datetime


class PhotoLinkIn(Input):
    token: str = Field(min_length=10, max_length=80)


class PhotoPageOut(BaseModel):
    """Những gì trang chụp trên điện thoại được biết. Không có nội dung câu hỏi, vì ai cầm đường dẫn cũng mở được."""

    attempt_id: int
    question_id: int
    title: str
    given_name: str
    number: int  # số thứ tự câu trong bài của sinh viên này
    limit: int
    photos: list[AnswerPhotoOut]
    expires_at: datetime
    server_time: datetime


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
    photo_limit: int  # số ảnh nhiều nhất cho mỗi câu tự luận, 0 là bài không nhận ảnh
    questions: list[AttemptQuestion]
    answers: list[SavedAnswer]
    photos: list[AnswerPhotoOut]


class AttemptClock(BaseModel):
    """Trang làm bài hỏi định kỳ, để nhận ngay giờ được cộng thêm hoặc lệnh thu bài."""

    deadline_at: datetime
    server_time: datetime
    submitted: bool


class AnswerIn(Input):
    choice_ids: list[Id] = Field(default_factory=list, max_length=8)
    text: str = Field(default="", max_length=20000)


ReportedEvent = Literal[
    "no_face", "multi_face", "phone", "book", "tab_hidden", "fullscreen_exit", "camera_off", "paste", "photo"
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
    images: list[str]
    points: Decimal
    choices: list[ChoiceOut] | None
    choice_ids: list[int]
    text: str
    photos: list[AnswerPhotoOut]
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
    appeal_until: datetime | None  # hạn gửi phúc khảo; trống khi không nhận hoặc chưa có điểm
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
    deadline_at: datetime | None
    submitted_at: datetime | None
    extra_minutes: int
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
    images: list[str]
    points: Decimal
    choices: list[ChoiceOut]
    rubric: str
    explanation: str
    choice_ids: list[int]
    text: str
    photos: list[AnswerPhotoOut]
    transcript: str  # chữ AI đọc được từ ảnh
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
    feedback: Words(0, 5000) = ""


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
    images: list[str]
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
    note: Words(0, 1000) = ""


class ComparedAnswer(BaseModel):
    question_id: int
    position: int
    content: str
    images: list[str]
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
    kind: Literal["assignment", "score", "appeal", "review", "closed", "request"]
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
    images: list[str]
    choices: list[ChoiceOut]
    explanation: str


class ReviewSetDetail(ReviewSet):
    questions: list[ReviewQuestion]


# ---------- Kho ôn tập ----------


class PracticeChapter(BaseModel):
    chapter: str  # rỗng là chưa ghi chương
    total: int
    done: int  # số câu đã ôn ít nhất một lần
    wrong: int  # số câu lần gần nhất làm sai


class PracticeCourse(BaseModel):
    course_id: int
    name: str
    code: str
    total: int
    done: int
    wrong: int
    chapters: list[PracticeChapter]


class PracticeQuestion(BaseModel):
    id: int
    kind: QuestionKind
    chapter: str
    content: str
    images: list[str]
    choices: list[AttemptChoice]


class PracticeAnswerIn(Input):
    question_id: Id
    choice_ids: list[Id] = Field(min_length=1, max_length=8)


class PracticeVerdict(BaseModel):
    """Chỉ gửi đáp án của câu vừa trả lời, không gửi trước đáp án của cả lượt."""

    right: bool
    correct_ids: list[int]
    explanation: str


class PoolChapter(BaseModel):
    chapter: str
    total: int  # câu trắc nghiệm chưa lưu trữ
    open: int
    hidden: int  # đã mở nhưng đang tự ẩn vì nằm trong bài chưa thi xong


class PoolMiss(BaseModel):
    question_id: int
    content: str
    chapter: str
    students: int
    first_right: float  # tỉ lệ sinh viên đúng ngay lần đầu, 0 đến 1


class PracticePool(BaseModel):
    chapters: list[PoolChapter]
    students: int  # số sinh viên đã ôn ít nhất một câu
    answers: int  # tổng số lượt trả lời
    missed: list[PoolMiss]


class PoolIn(Input):
    chapter: str | None = Field(default=None, max_length=150)  # bỏ trống là cả học phần
    open: bool


class QuestionPoolIn(Input):
    open: bool


# ---------- Xác nhận giảng viên ----------

RequestStatus = Literal["open", "approved", "rejected"]


class ProofOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    filename: str
    media_type: str
    size: int


class TeacherRequestOut(BaseModel):
    id: int
    status: RequestStatus
    workplace: str
    note: str
    created_at: datetime
    decided_at: datetime | None
    reason: str
    proofs: list[ProofOut]


class MyTeacherRequest(BaseModel):
    request: TeacherRequestOut | None


class TeacherRequestRow(TeacherRequestOut):
    user_id: int
    full_name: str
    email: str
    registered_at: datetime
    reviewer: str | None
    earlier: int  # số lần gửi trước đó của cùng người


class RejectIn(Input):
    reason: Words(5, 500)


# ---------- Kiểm tra nhanh ----------

QuickKind = Literal["single", "multiple", "short"]
QuickMode = Literal["together", "anytime"]
QuickState = Literal["draft", "open", "running", "ended"]
QuickShow = Literal["all", "score", "end"]
QuickOption = Annotated[str, Field(min_length=1, max_length=1000)]
QuickName = Words(2, 80)


class QuickQuestionIn(Input):
    kind: QuickKind
    text: Words(1, 5000)
    images: list[PictureId] = Field(default_factory=list, max_length=6)
    options: list[QuickOption] = Field(default_factory=list, max_length=8)
    answers: list[Annotated[int, Field(ge=1, le=8)]] = Field(default_factory=list, max_length=8)  # số thứ tự phương án đúng, từ 1
    accepts: list[Annotated[str, Field(min_length=1, max_length=200)]] = Field(default_factory=list, max_length=10)
    explanation: Words(0, 5000) = ""


class QuickQuestion(BaseModel):
    id: int
    kind: QuickKind
    text: str
    images: list[str]
    options: list[str]
    answers: list[int]
    accepts: list[str]
    explanation: str


class QuickTestIn(Input):
    title: Words(2, 200)
    mode: QuickMode = "together"
    duration_minutes: int = Field(default=15, ge=1, le=300)
    shuffle: bool = True
    show_result: QuickShow = "score"
    ends_at: Moment | None = None  # hạn chót, chỉ dùng khi mode là anytime
    roster: list[QuickName] = Field(default_factory=list, max_length=300)
    questions: list[QuickQuestionIn] = Field(default_factory=list, max_length=100)


class QuickTestSummary(BaseModel):
    id: int
    code: str
    title: str
    mode: QuickMode
    state: QuickState
    duration_minutes: int
    question_count: int
    joined: int
    submitted: int
    average: Decimal | None
    created_at: datetime
    started_at: datetime | None
    ends_at: datetime | None
    ended_at: datetime | None


class QuickTestOut(QuickTestSummary):
    shuffle: bool
    show_result: QuickShow
    roster: list[str]
    questions: list[QuickQuestion]
    server_time: datetime


class QuickExtend(Input):
    minutes: int = Field(ge=1, le=60)


class QuickKeyIn(Input):
    question_id: Id
    answers: list[Annotated[int, Field(ge=1, le=8)]] = Field(default_factory=list, max_length=8)
    accepts: list[Annotated[str, Field(min_length=1, max_length=200)]] = Field(default_factory=list, max_length=10)


class QuickEntryRow(BaseModel):
    id: int
    name: str
    status: Literal["waiting", "working", "submitted"]
    released: bool  # đang chờ vào lại từ máy khác
    answered: int
    correct: int | None
    score: Decimal | None
    joined_at: datetime
    started_at: datetime | None
    submitted_at: datetime | None
    auto_submitted: bool
    leaves: int


class QuickQuestionStat(BaseModel):
    id: int
    right: int
    wrong: int
    blank: int
    picks: list[int]  # số người chọn từng phương án


class QuickStats(BaseModel):
    submitted: int
    average: Decimal | None
    highest: Decimal | None
    lowest: Decimal | None
    histogram: list[int]  # số bài theo từng khoảng một điểm, từ 0 tới 10
    questions: list[QuickQuestionStat]


class ReadFileOut(BaseModel):
    text: str  # hình nằm trong chữ dưới dạng [[hinh:khoá]]
    pictures: int
    formulas: int
    unread: int  # hình hoặc công thức kiểu cũ không chuyển được


class RosterName(BaseModel):
    name: str
    taken: bool


class JoinInfo(BaseModel):
    code: str
    title: str
    host: str
    mode: QuickMode
    state: QuickState
    duration_minutes: int
    question_count: int
    roster: list[RosterName]
    me: str | None  # tên đã dùng ở máy này, nếu đã vào


class JoinIn(Input):
    name: QuickName


class JoinStatus(BaseModel):
    name: str
    title: str
    host: str
    mode: QuickMode
    state: QuickState
    status: Literal["waiting", "working", "submitted"]
    joined: int
    starts_at: datetime | None
    deadline_at: datetime | None
    server_time: datetime


class QuickPaperOption(BaseModel):
    id: int
    text: str


class QuickPaperQuestion(BaseModel):
    id: int
    kind: QuickKind
    text: str
    images: list[str]
    options: list[QuickPaperOption]


class QuickPaper(BaseModel):
    name: str
    title: str
    host: str
    deadline_at: datetime
    server_time: datetime
    questions: list[QuickPaperQuestion]
    answers: list[SavedAnswer]


class QuickResultQuestion(BaseModel):
    id: int
    kind: QuickKind
    text: str
    images: list[str]
    options: list[QuickPaperOption]
    choice_ids: list[int]
    given: str
    right: bool
    answers: list[int]
    accepts: list[str]
    explanation: str


class QuickResult(BaseModel):
    name: str
    title: str
    submitted_at: datetime
    auto_submitted: bool
    total: int
    correct: int | None
    score: Decimal | None
    details_visible: bool
    ended: bool
    show_result: QuickShow
    questions: list[QuickResultQuestion]


# ---------- Trang công khai ----------


class SiteInfo(BaseModel):
    """Thông tin cho khách chưa đăng nhập; các con số đếm trực tiếp từ database."""

    teachers: int
    students: int
    classes: int
    submissions: int
    mail: bool  # máy chủ gửi được thư đặt lại mật khẩu
    contact: str  # email của người vận hành, trống khi chưa đặt
    address: str  # địa chỉ để đưa cho người khác mở, trống thì dùng địa chỉ đang xem


# ---------- Quản trị ----------


class AdminUserRow(BaseModel):
    id: int
    full_name: str
    email: str
    role: Role
    student_code: str
    created_at: datetime
    last_seen_at: datetime | None
    locked_at: datetime | None
    email_verified_at: datetime | None
    waiting_code: bool  # đăng ký rồi nhưng chưa nhập mã trong thư
    second_factor: bool
    teaching: int  # số lớp phụ trách
    attempts: int  # số bài đã làm


class LockIn(Input):
    reason: Words(5, 300)


class RoleIn(Input):
    role: Literal["teacher", "student", "tutor"]


class ResetLinkOut(BaseModel):
    link: str  # chỉ hiện một lần cho quản trị viên
    expires_at: datetime


class LogRow(BaseModel):
    id: int
    at: datetime
    action: str
    actor: str | None
    actor_id: int | None
    entity: str
    entity_id: int | None
    subject: str | None  # tên người bị tác động, khi thao tác nhắm vào một tài khoản
    ip: str
    detail: dict[str, object]


class SystemStatus(BaseModel):
    teachers: int
    students: int
    tutors: int
    locked: int
    open_requests: int
    online: int  # số phiên hoạt động trong 15 phút qua
    working: int  # số bài đang làm
    waiting_ai: int  # số câu tự luận đang chờ AI
    database_bytes: int | None
    picture_bytes: int
    mail: bool
    ai: bool
    public_address: bool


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
