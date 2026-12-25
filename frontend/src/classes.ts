import { api } from "./api";

export interface Member {
  id: number;
  full_name: string;
  email: string | null;
  joined_at: string;
}

export interface ClassSummary {
  id: number;
  name: string;
  subject_id: string;
  grade: number;
  school_year: string;
  teacher_name: string;
  student_count: number;
  code: string | null;
  created_at: string;
}

export interface ClassDetail extends ClassSummary {
  members: Member[];
}

export interface ClassInput {
  name: string;
  subject_id: string;
  grade: number;
  school_year: string;
}

export const classesApi = {
  list: () => api<ClassSummary[]>("/classes"),
  get: (id: number) => api<ClassDetail>(`/classes/${id}`),
  create: (data: ClassInput) => api<ClassDetail>("/classes", { json: data }),
  update: (id: number, data: Partial<ClassInput>) => api<ClassDetail>(`/classes/${id}`, { method: "PATCH", json: data }),
  renewCode: (id: number) => api<ClassDetail>(`/classes/${id}/code`, { method: "POST" }),
  remove: (id: number) => api<void>(`/classes/${id}`, { method: "DELETE" }),
  removeMember: (id: number, studentId: number) => api<void>(`/classes/${id}/members/${studentId}`, { method: "DELETE" }),
  join: (code: string) => api<ClassSummary>("/classes/join", { json: { code } }),
  leave: (id: number) => api<void>(`/classes/${id}/leave`, { method: "POST" }),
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

export function inviteLink(code: string): string {
  return `${window.location.origin}/lop-hoc?ma=${code}`;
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
