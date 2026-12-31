import { all, api, items } from "./api";
import type * as T from "./api-types";
import { withoutMath } from "./richText";

// ---------- Kiểu dữ liệu từ API ----------
// Sinh tự động từ mô tả API của máy chủ (api-types.ts); ở đây chỉ đặt tên ngắn để dùng trong giao diện.

export type Kind = T.QuestionOut["kind"];
export type Course = T.CourseResponse;
export type Choice = T.ChoiceOut;
export type Question = T.QuestionOut;
export type QuestionInput = Omit<T.QuestionIn, "choices" | "practice"> & {
  /** Bỏ trống thì câu đang ở trong hay ngoài kho ôn tập vẫn giữ nguyên. */
  practice?: boolean;
  /** id giữ nguyên khi sửa câu đã có, để bài làm cũ không mất lựa chọn. */
  choices: { id?: number | null; content: string; is_correct: boolean }[];
};
export type ExamSummary = T.ExamSummary;
export type ExamDetail = T.ExamDetail;
export type ExamInput = T.ExamIn;
export type Assignment = T.AssignmentOut;
export type AssignmentInput = T.AssignmentIn;
export type ShowResult = Assignment["show_result"];
export type AssignmentState = Assignment["state"];
export type MyStatus = NonNullable<Assignment["my_status"]>;
export type AttemptQuestion = T.AttemptQuestion;
export type SavedAnswer = T.SavedAnswer;
export type Attempt = T.AttemptOut;
export type AnswerPhoto = T.AnswerPhotoOut;
export type PhotoPage = T.PhotoPageOut;
export type AppealBrief = T.AppealBrief;
export type Appeal = T.AppealOut;
export type QuestionStat = T.QuestionStat;
export type AssignmentStats = T.AssignmentStats;
export type Notice = T.Notice;
export type EventKind = T.EventOut["kind"];
export type ReportedEvent = T.EventIn["kind"];
export type ResultQuestion = T.ResultQuestion;
export type AttemptResult = T.AttemptResult;
export type RosterRow = T.RosterRow;
export type ReviewAnswer = T.ReviewAnswer;
export type AttemptReview = T.AttemptReview;
export type HistoryEntry = T.HistoryEntry;
export type CourseDocument = T.DocumentOut;
export type AIStatus = T.AIStatus;
export type ReviewSet = T.ReviewSet;
export type ReviewSetDetail = T.ReviewSetDetail;
export type PracticeCourse = T.PracticeCourse;
export type PracticeQuestion = T.PracticeQuestion;
export type PracticePool = T.PracticePool;
export type SampleSummary = T.SampleSummary;
export type SampleDetail = T.SampleDetail;
export type SampleResult = T.SampleResultOut;
export type SiteInfo = T.SiteInfo;
export type IntegrityReport = T.IntegrityReport;
export type IntegrityPerson = T.IntegrityPerson;
export type SimilarPair = T.SimilarPair;
export type LeaveRow = T.LeaveRow;
export type ComparedAttempts = T.ComparedAttempts;
export type Verdict = T.IntegrityVerdict["verdict"];

// ---------- Gọi API ----------

function query(params: Record<string, string | number | boolean | null | undefined>): string {
  const search = new URLSearchParams();
  for (const [key, value] of Object.entries(params)) {
    if (value !== undefined && value !== null && value !== "") search.set(key, String(value));
  }
  const text = search.toString();
  return text ? `?${text}` : "";
}

export const coursesApi = {
  list: () => items<Course>("/courses"),
  get: (id: number) => api<Course>(`/courses/${id}`),
  create: (data: { name: string; code: string }) => api<Course>("/courses", { json: data }),
  update: (id: number, data: { name?: string; code?: string }) =>
    api<Course>(`/courses/${id}`, { method: "PATCH", json: data }),
  remove: (id: number) => api<void>(`/courses/${id}`, { method: "DELETE" }),
  chapters: (id: number) => items<string>(`/courses/${id}/chapters`),
};

export interface QuestionFilters {
  q?: string;
  chapter?: string | null;
  difficulty?: number | null;
  kind?: Kind | null;
  archived?: boolean;
  practice?: boolean;
  offset?: number;
  limit?: number;
}

export const questionsApi = {
  list: (courseId: number, filters: QuestionFilters = {}) =>
    api<T.Page<Question>>(`/courses/${courseId}/questions${query({ ...filters })}`),
  all: (courseId: number) => all<Question>(`/courses/${courseId}/questions`),
  figures: (courseId: number) => api<T.QuestionFigures>(`/courses/${courseId}/question-figures`),
  create: (courseId: number, data: QuestionInput) =>
    api<Question>(`/courses/${courseId}/questions`, { json: data }),
  get: (id: number) => api<Question>(`/questions/${id}`),
  update: (id: number, data: QuestionInput) => api<Question>(`/questions/${id}`, { method: "PUT", json: data }),
  remove: (id: number) => api<void>(`/questions/${id}`, { method: "DELETE" }),
  restore: (id: number) => api<Question>(`/questions/${id}/restore`, { method: "POST" }),
  createMany: (courseId: number, questions: QuestionInput[]) =>
    api<{ created: number }>(`/courses/${courseId}/questions/batch`, { json: { questions } }),
  import: (courseId: number, file: File) => {
    const body = new FormData();
    body.append("file", file);
    return api<{ created: number }>(`/courses/${courseId}/questions/import`, { body });
  },
  generate: (
    courseId: number,
    data: { chapter: string; topic: string; kind: Kind; difficulty: number; count: number },
  ) => api<T.Page<QuestionInput>>(`/courses/${courseId}/questions/generate`, { json: data }).then((page) => page.items),
};

export const examsApi = {
  list: (courseId?: number) => all<ExamSummary>(`/exams${query({ course_id: courseId })}`),
  get: (id: number) => api<ExamDetail>(`/exams/${id}`),
  create: (courseId: number, data: ExamInput) => api<ExamDetail>(`/courses/${courseId}/exams`, { json: data }),
  update: (id: number, data: ExamInput) => api<ExamDetail>(`/exams/${id}`, { method: "PUT", json: data }),
  copy: (id: number) => api<ExamDetail>(`/exams/${id}/copy`, { method: "POST" }),
  remove: (id: number) => api<void>(`/exams/${id}`, { method: "DELETE" }),
  pick: (
    courseId: number,
    rules: { chapter?: string | null; difficulty?: number | null; kind?: Kind | null; count: number }[],
    exclude: number[],
    withPractice: boolean,
  ) =>
    api<{ question_ids: number[]; shortages: string[] }>(`/courses/${courseId}/exams/pick`, {
      json: { rules, exclude, with_practice: withPractice },
    }),
};

export const assignmentsApi = {
  list: (classId?: number) => all<Assignment>(`/assignments${query({ class_id: classId })}`),
  get: (id: number) => api<Assignment>(`/assignments/${id}`),
  create: (data: AssignmentInput) => api<Assignment>("/assignments", { json: data }),
  update: (id: number, data: Partial<AssignmentInput>) =>
    api<Assignment>(`/assignments/${id}`, { method: "PATCH", json: data }),
  remove: (id: number) => api<void>(`/assignments/${id}`, { method: "DELETE" }),
  start: (id: number) => api<Attempt>(`/assignments/${id}/start`, { method: "POST", repeatable: true }),
  close: (id: number, collect: boolean) => api<Assignment>(`/assignments/${id}/close`, { json: { collect } }),
  roster: (id: number) => items<RosterRow>(`/assignments/${id}/attempts`),
  stats: (id: number) => api<AssignmentStats>(`/assignments/${id}/stats`),
};

export const appealsApi = {
  list: (assignmentId?: number) => all<Appeal>(`/appeals${query({ assignment_id: assignmentId })}`),
  create: (attemptId: number, questionId: number, reason: string) =>
    api<Appeal>(`/attempts/${attemptId}/appeals`, { json: { question_id: questionId, reason } }),
  withdraw: (id: number) => api<void>(`/appeals/${id}`, { method: "DELETE" }),
  resolve: (id: number, points: number, reply: string) =>
    api<Appeal>(`/appeals/${id}/resolve`, { json: { points, reply } }),
};

export const noticesApi = { list: () => items<Notice>("/notices") };

export const attemptsApi = {
  get: (id: number) => api<Attempt>(`/attempts/${id}`),
  save: (id: number, questionId: number, data: { choice_ids?: number[]; text?: string }) =>
    api<SavedAnswer>(`/attempts/${id}/answers/${questionId}`, { method: "PUT", json: data }),
  clock: (id: number) => api<T.AttemptClock>(`/attempts/${id}/clock`),
  extend: (id: number, minutes: number) => api<T.AttemptClock>(`/attempts/${id}/extend`, { json: { minutes } }),
  reopen: (id: number, minutes: number, reason: string) => api<T.AttemptClock>(`/attempts/${id}/reopen`, { json: { minutes, reason } }),
  submit: (id: number) => api<AttemptResult>(`/attempts/${id}/submit`, { method: "POST", repeatable: true }),
  event: (id: number, kind: ReportedEvent, detail = "") =>
    api<void>(`/attempts/${id}/events`, { json: { kind, detail } }),
  result: (id: number) => api<AttemptResult>(`/attempts/${id}/result`),
  review: (id: number) => api<AttemptReview>(`/attempts/${id}/review`),
  history: (id: number) => items<HistoryEntry>(`/attempts/${id}/history`),
  grade: (id: number, questionId: number, points: number, feedback: string) =>
    api<AttemptReview>(`/attempts/${id}/answers/${questionId}/grade`, { method: "PUT", json: { points, feedback } }),
  regrade: (id: number, questionId: number) =>
    api<AttemptReview>(`/attempts/${id}/answers/${questionId}/regrade`, { method: "POST" }),
};

function photoBody(photo: Blob): FormData {
  const body = new FormData();
  body.append("file", photo, "trang");
  return body;
}

/** Ảnh bài viết tay của một bài làm. Mã ảnh do trình duyệt đặt, nên gửi lại khi mất mạng cũng không bị trùng. */
export const photosApi = {
  url: (attemptId: number, photoId: string) => `/api/attempts/${attemptId}/photos/${photoId}`,
  list: (attemptId: number) => items<AnswerPhoto>(`/attempts/${attemptId}/photos`),
  add: (attemptId: number, questionId: number, photoId: string, photo: Blob) =>
    api<AnswerPhoto>(`/attempts/${attemptId}/answers/${questionId}/photos/${photoId}`, { method: "PUT", body: photoBody(photo) }),
  remove: (attemptId: number, photoId: string) => api<void>(`/attempts/${attemptId}/photos/${photoId}`, { method: "DELETE", repeatable: true }),
  link: (attemptId: number, questionId: number) =>
    api<T.PhotoLinkOut>(`/attempts/${attemptId}/answers/${questionId}/photo-link`, { method: "POST", repeatable: true }),
};

/** Trang chụp mở bằng điện thoại: không đăng nhập, mã trong đường dẫn đổi lấy vé gửi ảnh cho đúng một câu. */
export const photoLinkApi = {
  open: (token: string) => api<PhotoPage>("/photo-links", { json: { token }, repeatable: true }),
  get: (place: string) => api<PhotoPage>(`/photo-links/${place}`),
  url: (place: string, photoId: string) => `/api/photo-links/${place}/photos/${photoId}`,
  add: (place: string, photoId: string, photo: Blob) =>
    api<AnswerPhoto>(`/photo-links/${place}/photos/${photoId}`, { method: "PUT", body: photoBody(photo) }),
  remove: (place: string, photoId: string) => api<void>(`/photo-links/${place}/photos/${photoId}`, { method: "DELETE", repeatable: true }),
};

export const documentsApi = {
  list: (courseId: number) => items<CourseDocument>(`/courses/${courseId}/documents`),
  upload: (courseId: number, file: File) => {
    const body = new FormData();
    body.append("file", file);
    return api<CourseDocument>(`/courses/${courseId}/documents`, { body });
  },
  remove: (id: number) => api<void>(`/documents/${id}`, { method: "DELETE" }),
  aiStatus: () => api<AIStatus>("/ai/status"),
};

export const reviewApi = {
  list: () => items<ReviewSet>("/review"),
  get: (id: number) => api<ReviewSetDetail>(`/review/${id}`),
};

/** Kho ôn tập của học phần. Đáp án chỉ về máy sau khi đã trả lời câu đó. */
export const practiceApi = {
  courses: () => items<PracticeCourse>("/practice"),
  course: (id: number) => api<PracticeCourse>(`/practice/${id}`),
  draw: (id: number, options: { chapter: string | null; count: number; onlyWrong: boolean }) => {
    const search = new URLSearchParams({ count: String(options.count), only_wrong: String(options.onlyWrong) });
    if (options.chapter !== null) search.set("chapter", options.chapter); // chuỗi rỗng là nhóm câu chưa ghi chương
    return items<PracticeQuestion>(`/practice/${id}/questions?${search}`);
  },
  answer: (id: number, questionId: number, choiceIds: number[]) =>
    api<T.PracticeVerdict>(`/practice/${id}/answers`, { json: { question_id: questionId, choice_ids: choiceIds } }),
  pool: (courseId: number) => api<PracticePool>(`/courses/${courseId}/practice`),
  open: (courseId: number, open: boolean, chapter: string | null) =>
    api<PracticePool>(`/courses/${courseId}/practice`, { method: "PUT", json: { chapter, open } }),
  openQuestion: (questionId: number, open: boolean) =>
    api<Question>(`/questions/${questionId}/practice`, { method: "PUT", json: { open } }),
};

export const integrityApi = {
  report: (id: number) => api<IntegrityReport>(`/assignments/${id}/integrity`),
  compare: (id: number, first: number, second: number) =>
    api<ComparedAttempts>(`/assignments/${id}/compare${query({ first, second })}`),
  review: (id: number, data: T.IntegrityReviewIn) =>
    api<void>(`/assignments/${id}/integrity/review`, { method: "PUT", json: data }),
};

export const siteApi = {
  info: () => api<SiteInfo>("/site"),
  samples: () => items<SampleSummary>("/samples"),
  sample: (slug: string) => api<SampleDetail>(`/samples/${slug}`),
  finish: (slug: string, data: T.SampleResultIn) => api<SampleResult>(`/samples/${slug}/results`, { json: data }),
};

// ---------- Nhãn và định dạng ----------

export const KIND_LABEL: Record<Kind, string> = {
  single: "Một đáp án",
  multiple: "Nhiều đáp án",
  essay: "Tự luận",
};

export const DIFFICULTY_LABEL: Record<number, string> = { 1: "Dễ", 2: "Trung bình", 3: "Khó" };

export const EVENT_LABEL: Record<EventKind, string> = {
  no_face: "Không thấy khuôn mặt",
  multi_face: "Có người khác trong khung hình",
  phone: "Có điện thoại trong khung hình",
  book: "Có sách vở trong khung hình",
  tab_hidden: "Rời khỏi trang làm bài",
  fullscreen_exit: "Thoát toàn màn hình",
  camera_off: "Tắt hoặc mất camera",
  paste: "Dán nội dung từ ngoài",
  new_device: "Mở bài trên thiết bị khác",
  photo: "Chụp bài viết tay",
};

/** Việc được phép, chỉ ghi lại để giảng viên biết. */
export const NEUTRAL_EVENTS = new Set<EventKind>(["photo"]);

export const SHOW_RESULT_LABEL: Record<ShowResult, string> = {
  after_submit: "Ngay sau khi nộp",
  after_close: "Sau khi bài đóng",
  never: "Không hiện",
};

/** Hạn gửi phúc khảo, tính từ lúc công bố điểm. */
export const APPEAL_DAYS: { value: number; label: string }[] = [
  { value: 0, label: "Không nhận" },
  { value: 3, label: "Trong 3 ngày" },
  { value: 7, label: "Trong 7 ngày" },
  { value: 14, label: "Trong 14 ngày" },
  { value: 30, label: "Trong 30 ngày" },
];

export const LETTERS = "ABCDEFGH";

export function points(value: string | number | null | undefined): string {
  if (value === null || value === undefined) return "";
  const number = typeof value === "string" ? Number(value) : value;
  return number.toLocaleString("vi-VN", { maximumFractionDigits: 2 });
}

export function dateTime(iso: string): string {
  return new Date(iso).toLocaleString("vi-VN", {
    hour: "2-digit",
    minute: "2-digit",
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
  });
}

export function shortDateTime(iso: string): string {
  const date = new Date(iso);
  const today = new Date();
  const time = date.toLocaleTimeString("vi-VN", { hour: "2-digit", minute: "2-digit" });
  if (date.toDateString() === today.toDateString()) return `${time} hôm nay`;
  const tomorrow = new Date(today);
  tomorrow.setDate(today.getDate() + 1);
  if (date.toDateString() === tomorrow.toDateString()) return `${time} ngày mai`;
  return `${time}, ${date.toLocaleDateString("vi-VN", { day: "2-digit", month: "2-digit" })}`;
}

/** Giá trị cho ô datetime-local theo giờ máy người dùng. */
export function toLocalInput(date: Date): string {
  const shifted = new Date(date.getTime() - date.getTimezoneOffset() * 60000);
  return shifted.toISOString().slice(0, 16);
}

export function fromLocalInput(value: string): string {
  return new Date(value).toISOString();
}

export function plainText(value: string, length = 140): string {
  const text = withoutMath(value).replace(/\s+/g, " ").trim();
  return text.length > length ? `${text.slice(0, length - 1)}…` : text;
}

/** Thời gian còn lại dạng ngắn: "còn 45 phút", "còn 2 giờ", "mở sau 3 ngày". */
export function relative(iso: string, prefix: string): string {
  const diff = new Date(iso).getTime() - Date.now();
  const minutes = Math.round(Math.abs(diff) / 60000);
  if (diff < 0 && minutes === 0) return "vừa xong";
  const text =
    minutes < 60 ? `${minutes} phút` : minutes < 60 * 24 ? `${Math.round(minutes / 60)} giờ` : `${Math.round(minutes / 1440)} ngày`;
  return diff >= 0 ? `${prefix} ${text}` : `${text} trước`;
}

/** Chuyển câu hỏi đang có thành dữ liệu cho biểu mẫu sửa. */
export function toQuestionInput(question: Question): QuestionInput {
  return {
    kind: question.kind,
    chapter: question.chapter,
    difficulty: question.difficulty,
    content: question.content,
    explanation: question.explanation,
    rubric: question.rubric,
    images: question.images,
    choices: question.choices.map(({ id, content, is_correct }) => ({ id, content, is_correct })),
  };
}

export function savedText(question: Question): string {
  return question.regraded > 0 ? `Đã đổi đáp án và chấm lại ${question.regraded} bài.` : "Đã lưu thay đổi.";
}
