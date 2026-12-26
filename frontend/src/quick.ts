import { all, api, items } from "./api";
import type * as T from "./api-types";

// ---------- Kiểm tra nhanh ----------

export type QuickTest = T.QuickTestOut;
export type QuickSummary = T.QuickTestSummary;
export type QuickInput = T.QuickTestIn;
export type QuickQuestion = T.QuickQuestion;
export type QuickKind = QuickQuestion["kind"];
export type QuickMode = QuickTest["mode"];
export type QuickState = QuickTest["state"];
export type QuickShow = QuickTest["show_result"];
export type QuickEntry = T.QuickEntryRow;
export type QuickStats = T.QuickStats;
export type QuickResult = T.QuickResult;
export type JoinInfo = T.JoinInfo;
export type JoinStatus = T.JoinStatus;
export type QuickPaper = T.QuickPaper;
export type ReadFile = T.ReadFileOut;

const post = (path: string, json?: unknown) => api<QuickTest>(path, { method: "POST", json });

export const quickApi = {
  list: () => all<QuickSummary>("/quick-tests"),
  get: (id: number) => api<QuickTest>(`/quick-tests/${id}`),
  create: (data: QuickInput) => post("/quick-tests", data),
  fromExam: (examId: number) => post(`/quick-tests/from-exam/${examId}`),
  readFile: (file: File) => {
    const body = new FormData();
    body.append("file", file);
    return api<ReadFile>("/quick-tests/read-file", { body });
  },
  update: (id: number, data: QuickInput) => api<QuickTest>(`/quick-tests/${id}`, { method: "PUT", json: data }),
  remove: (id: number) => api<void>(`/quick-tests/${id}`, { method: "DELETE" }),
  copy: (id: number) => post(`/quick-tests/${id}/copy`),
  open: (id: number) => post(`/quick-tests/${id}/open`),
  back: (id: number) => post(`/quick-tests/${id}/back`),
  start: (id: number) => post(`/quick-tests/${id}/start`),
  extend: (id: number, minutes: number) => post(`/quick-tests/${id}/extend`, { minutes }),
  end: (id: number) => post(`/quick-tests/${id}/end`),
  fixKey: (id: number, questionId: number, key: { answers: number[]; accepts: string[] }) =>
    api<QuickTest>(`/quick-tests/${id}/key`, { method: "PUT", json: { question_id: questionId, ...key } }),
  entries: (id: number) => items<QuickEntry>(`/quick-tests/${id}/entries`),
  entry: (id: number, entryId: number) => api<QuickResult>(`/quick-tests/${id}/entries/${entryId}`),
  release: (id: number, entryId: number) => api<QuickEntry>(`/quick-tests/${id}/entries/${entryId}/release`, { method: "POST" }),
  reopenEntry: (id: number, entryId: number) => api<QuickEntry>(`/quick-tests/${id}/entries/${entryId}/reopen`, { method: "POST" }),
  removeEntry: (id: number, entryId: number) => api<void>(`/quick-tests/${id}/entries/${entryId}`, { method: "DELETE" }),
  stats: (id: number) => api<QuickStats>(`/quick-tests/${id}/stats`),
};

/** Phía học sinh. Vé vào phòng nằm trong cookie HttpOnly nên không phải truyền gì thêm. */
export const joinApi = {
  info: (code: string) => api<JoinInfo>(`/join/${encodeURIComponent(code)}`),
  enter: (code: string, name: string) => api<JoinStatus>(`/join/${code}`, { json: { name } }),
  me: (code: string) => api<JoinStatus>(`/join/${code}/me`),
  paper: (code: string) => api<QuickPaper>(`/join/${code}/paper`),
  save: (code: string, questionId: number, draft: { choice_ids: number[]; text: string }) =>
    api<T.SavedAnswer>(`/join/${code}/answers/${questionId}`, { method: "PUT", json: draft }),
  leave: (code: string) => api<void>(`/join/${code}/leaves`, { method: "POST" }),
  submit: (code: string) => api<QuickResult>(`/join/${code}/submit`, { method: "POST", repeatable: true }),
  result: (code: string) => api<QuickResult>(`/join/${code}/result`),
};

export const QUICK_KIND_LABEL: Record<QuickKind, string> = {
  single: "Một đáp án",
  multiple: "Nhiều đáp án",
  short: "Trả lời ngắn",
};

export const QUICK_STATE: Record<QuickState, { label: string; tone: string }> = {
  draft: { label: "Bản nháp", tone: "muted" },
  open: { label: "Phòng chờ", tone: "info" },
  running: { label: "Đang làm", tone: "open" },
  ended: { label: "Đã xong", tone: "done" },
};

export const QUICK_SHOW_LABEL: Record<QuickShow, string> = {
  score: "Điểm ngay khi nộp, đáp án khi kết thúc",
  all: "Điểm và đáp án ngay khi nộp",
  end: "Điểm và đáp án khi kết thúc",
};

export const joinLink = (code: string, origin: string) => `${origin}/vao-thi/${code}`;

type Checkable = Pick<QuickQuestion, "kind" | "options" | "answers" | "accepts"> & { text: string };

/** Điều còn thiếu khiến câu chưa dùng được, khớp với luật kiểm ở máy chủ. */
export function quickProblem(question: Checkable): string {
  if (!question.text.trim()) return "Chưa nhập câu hỏi";
  if (question.kind === "short") return question.accepts.some((text) => text.trim()) ? "" : "Chưa có đáp án";
  if (question.options.filter((option) => option.trim()).length < 2) return "Cần ít nhất hai phương án";
  if (question.answers.length === 0) return "Chưa chọn đáp án đúng";
  if (question.kind === "single" && question.answers.length > 1) return "Chỉ được một đáp án đúng";
  return "";
}

// ---------- Xác nhận giảng viên ----------

export type TeacherRequest = T.TeacherRequestOut;
export type TeacherRequestRow = T.TeacherRequestRow;

export const requestsApi = {
  mine: () => api<T.MyTeacherRequest>("/teacher-requests/mine").then((result) => result.request),
  send: (workplace: string, note: string, files: File[]) => {
    const body = new FormData();
    body.append("workplace", workplace);
    body.append("note", note);
    for (const file of files) body.append("files", file);
    return api<TeacherRequest>("/teacher-requests", { body });
  },
  list: (status: TeacherRequest["status"]) => all<TeacherRequestRow>(`/teacher-requests?status=${status}`),
  approve: (id: number) => api<void>(`/teacher-requests/${id}/approve`, { method: "POST" }),
  reject: (id: number, reason: string) => api<void>(`/teacher-requests/${id}/reject`, { json: { reason } }),
};
