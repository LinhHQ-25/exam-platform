import { api, items } from "./api";
import type * as T from "./api-types";

export type Member = T.MemberResponse;
export type ClassSummary = T.ClassSummary;
export type ClassDetail = T.ClassDetail;
export type ClassInput = T.ClassCreate;

export const TERM_LABEL: Record<number, string> = { 1: "Học kỳ 1", 2: "Học kỳ 2", 3: "Học kỳ hè" };

export function termText(item: { term: number; school_year: string }): string {
  return `${TERM_LABEL[item.term] ?? `Học kỳ ${item.term}`}, ${formatSchoolYear(item.school_year)}`;
}

export function currentTerm(today = new Date()): number {
  const month = today.getMonth() + 1;
  if (month >= 8 || month === 1) return 1;
  if (month <= 5) return 2;
  return 3;
}

/** Báo cho thanh bên tải lại danh sách lớp sau khi lớp đổi. */
export const CLASSES_CHANGED = "classes-changed";

async function changing<T>(work: Promise<T>): Promise<T> {
  const result = await work;
  window.dispatchEvent(new Event(CLASSES_CHANGED));
  return result;
}

export const classesApi = {
  list: () => items<ClassSummary>("/classes"),
  get: (id: number) => api<ClassDetail>(`/classes/${id}`),
  create: (data: ClassInput) => changing(api<ClassDetail>("/classes", { json: data })),
  update: (id: number, data: T.ClassUpdate) => changing(api<ClassDetail>(`/classes/${id}`, { method: "PATCH", json: data })),
  renewCode: (id: number) => api<ClassDetail>(`/classes/${id}/code`, { method: "POST" }),
  /** Lớp đã có bài nộp thì phải gửi kèm đúng tên lớp. */
  remove: (id: number, confirm = "") => changing(api<void>(`/classes/${id}?confirm=${encodeURIComponent(confirm)}`, { method: "DELETE" })),
  removeMember: (id: number, studentId: number) => changing(api<void>(`/classes/${id}/members/${studentId}`, { method: "DELETE" })),
  join: (code: string) => changing(api<ClassSummary>("/classes/join", { json: { code } })),
  leave: (id: number) => changing(api<void>(`/classes/${id}/leave`, { method: "POST" })),
};

export function schoolYearOptions(today = new Date()): string[] {
  const start = today.getMonth() >= 6 ? today.getFullYear() : today.getFullYear() - 1;
  return [start - 1, start, start + 1].map((year) => `${year}-${year + 1}`);
}

export function currentSchoolYear(today = new Date()): string {
  return schoolYearOptions(today)[1];
}

export function formatSchoolYear(value: string): string {
  return value.replace("-", " – ");
}

export function formatDay(iso: string): string {
  return new Date(iso).toLocaleDateString("vi-VN", { day: "2-digit", month: "2-digit", year: "numeric" });
}

export function inviteLink(code: string, origin: string): string {
  return `${origin}/lop-hoc?ma=${code}`;
}

export async function copyText(text: string): Promise<boolean> {
  try {
    await navigator.clipboard.writeText(text);
    return true;
  } catch {
    const area = document.createElement("textarea");
    area.value = text;
    area.setAttribute("readonly", "");
    area.style.position = "fixed";
    area.style.opacity = "0";
    document.body.appendChild(area);
    area.select();
    const ok = document.execCommand("copy");
    area.remove();
    return ok;
  }
}
