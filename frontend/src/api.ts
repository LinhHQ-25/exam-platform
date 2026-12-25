export type Role = "teacher" | "student";

export interface User {
  id: number;
  full_name: string;
  email: string;
  role: Role;
}

export const ROLE_LABEL: Record<Role, string> = {
  teacher: "Giáo viên",
  student: "Học sinh",
};

const TOKEN_KEY = "exam_platform_token";

export function getToken(): string | null {
  try {
    return localStorage.getItem(TOKEN_KEY);
  } catch {
    return null;
  }
}

export function setToken(token: string | null) {
  try {
    if (token) localStorage.setItem(TOKEN_KEY, token);
    else localStorage.removeItem(TOKEN_KEY);
  } catch {
    // Trình duyệt chặn lưu trữ: phiên chỉ tồn tại tới khi tải lại trang.
  }
}

export class ApiError extends Error {
  status: number;
  fields: Record<string, string>;

  constructor(status: number, message: string, fields: Record<string, string> = {}) {
    super(message);
    this.status = status;
    this.fields = fields;
  }
}

interface RequestOptions {
  method?: string;
  json?: unknown;
  form?: Record<string, string>;
}

export const SESSION_EXPIRED_EVENT = "exam:session-expired";

export async function api<T>(path: string, options: RequestOptions = {}): Promise<T> {
  const headers: Record<string, string> = {};
  let body: BodyInit | undefined;

  if (options.json !== undefined) {
    headers["Content-Type"] = "application/json";
    body = JSON.stringify(options.json);
  } else if (options.form) {
    body = new URLSearchParams(options.form);
  }

  const token = getToken();
  if (token) headers.Authorization = `Bearer ${token}`;

  let response: Response;
  try {
    response = await fetch(`/api${path}`, {
      method: options.method ?? (body ? "POST" : "GET"),
      headers,
      body,
    });
  } catch {
    throw new ApiError(0, "Không kết nối được tới máy chủ. Kiểm tra mạng rồi thử lại.");
  }

  if (response.status === 204) return undefined as T;
  const data = await response.json().catch(() => null);

  if (!response.ok) {
    if (response.status === 401 && token && path !== "/auth/login") {
      window.dispatchEvent(new Event(SESSION_EXPIRED_EVENT));
    }
    if (response.status === 422 && Array.isArray(data?.detail)) {
      const fields: Record<string, string> = {};
      for (const item of data.detail) {
        const name = item?.loc?.[item.loc.length - 1];
        if (typeof name === "string" && !fields[name]) fields[name] = "Giá trị này chưa hợp lệ.";
      }
      throw new ApiError(422, "Kiểm tra lại các ô được đánh dấu.", fields);
    }
    const message =
      typeof data?.detail === "string" ? data.detail : "Máy chủ đang gặp sự cố. Thử lại sau ít phút.";
    throw new ApiError(response.status, message);
  }

  return data as T;
}

export const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export function givenName(fullName: string): string {
  const parts = fullName.trim().split(/\s+/);
  return parts[parts.length - 1] ?? fullName;
}
