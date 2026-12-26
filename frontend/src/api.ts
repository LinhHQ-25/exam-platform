import type { Page, Problem, SessionOut, UserResponse } from "./api-types";

export type { Page };
export type User = UserResponse;
export type Role = User["role"];
export type DeviceSession = SessionOut;

export const ROLE_LABEL: Record<Role, string> = {
  teacher: "Giảng viên",
  student: "Sinh viên",
  tutor: "Gia sư",
  admin: "Quản trị viên",
};

/** Lỗi từ API. Máy chủ luôn trả cùng một dạng (RFC 9457), nên chỉ cần đọc ở một chỗ này. */
export class ApiError extends Error {
  status: number;
  /** Lỗi theo từng ô nhập, khoá là tên ô. */
  fields: Record<string, string>;
  /** Danh sách chỗ sai đúng thứ tự máy chủ gửi, dùng khi nhập từ tệp. */
  errors: { field: string; message: string }[];
  /** Mã cố định của loại lỗi, dùng khi giao diện phải rẽ sang bước khác. */
  code: string;
  /** Mã để tra trong nhật ký máy chủ. */
  requestId: string;

  constructor(status: number, message: string, problem?: Partial<Problem>) {
    super(message);
    this.status = status;
    this.errors = problem?.errors ?? [];
    this.code = problem?.code ?? "";
    this.requestId = problem?.request_id ?? "";
    this.fields = {};
    for (const { field, message: text } of this.errors) {
      const name = field.split(".").pop() ?? field;
      this.fields[name] ??= text;
    }
  }
}

interface RequestOptions {
  method?: string;
  json?: unknown;
  form?: Record<string, string>;
  body?: FormData;
  /** Cho phép tự gửi lại khi máy chủ bận. Mặc định chỉ bật với thao tác gửi hai lần vẫn cho cùng kết quả. */
  repeatable?: boolean;
}

export const SESSION_EXPIRED_EVENT = "exam:session-expired";
const TRIES = 4;
const BUSY = new Set([429, 502, 503, 504]);
const wait = (ms: number) => new Promise((resolve) => window.setTimeout(resolve, ms));

/** Thời gian chờ trước lần gửi lại: theo máy chủ nếu có, thêm độ lệch ngẫu nhiên để các máy không dồn vào một lúc. */
function pause(attempt: number, response?: Response): number {
  const asked = Number(response?.headers.get("Retry-After"));
  const seconds = asked > 0 ? asked : 0.5 * 2 ** attempt;
  return seconds * 1000 * (0.8 + Math.random() * 0.6);
}

async function send(path: string, init: RequestInit, repeatable: boolean): Promise<Response> {
  for (let attempt = 0; ; attempt += 1) {
    const last = !repeatable || attempt === TRIES - 1;
    try {
      const response = await fetch(`/api${path}`, init);
      // Bị chặn lâu (ví dụ nhập sai mật khẩu nhiều lần) thì báo ngay, không bắt người dùng ngồi chờ.
      if (last || !BUSY.has(response.status) || Number(response.headers.get("Retry-After")) > 10) return response;
      await wait(pause(attempt, response));
    } catch {
      if (last) throw new ApiError(0, "Không kết nối được tới máy chủ. Kiểm tra mạng rồi thử lại.");
      await wait(pause(attempt));
    }
  }
}

async function failure(response: Response): Promise<ApiError> {
  const problem = (await response.json().catch(() => null)) as Problem | null;
  return new ApiError(response.status, problem?.detail ?? "Máy chủ đang gặp sự cố. Thử lại sau ít phút.", problem ?? undefined);
}

export async function api<T>(path: string, options: RequestOptions = {}): Promise<T> {
  const headers: Record<string, string> = {};
  let body: BodyInit | undefined;

  if (options.json !== undefined) {
    headers["Content-Type"] = "application/json";
    body = JSON.stringify(options.json);
  } else if (options.form) {
    body = new URLSearchParams(options.form);
  } else if (options.body) {
    body = options.body;
  }

  // Phiên đăng nhập nằm trong cookie HttpOnly, trình duyệt tự gửi kèm; mã trên trang không đọc được.
  const method = options.method ?? (body ? "POST" : "GET");
  const response = await send(path, { method, headers, body }, options.repeatable ?? (method === "GET" || method === "PUT"));
  if (response.ok) return (response.status === 204 ? undefined : await response.json()) as T;
  if (response.status === 401 && path !== "/auth/login") window.dispatchEvent(new Event(SESSION_EXPIRED_EVENT));
  throw await failure(response);
}

/** Danh sách ngắn, máy chủ trả hết trong một lần. */
export async function items<T>(path: string): Promise<T[]> {
  return (await api<Page<T>>(path)).items;
}

/** Danh sách có phân trang: tải lần lượt tới khi đủ. */
export async function all<T>(path: string): Promise<T[]> {
  const size = 200;
  const found: T[] = [];
  for (;;) {
    const page = await api<Page<T>>(`${path}${path.includes("?") ? "&" : "?"}limit=${size}&offset=${found.length}`);
    found.push(...page.items);
    if (found.length >= page.total || page.items.length === 0) return found;
  }
}

export const STUDENT_CODE_PATTERN = /^[A-Za-z0-9][A-Za-z0-9.-]{3,19}$/;
export const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

/** Chủ tài khoản đã đóng tài khoản: email thật không còn, chỉ còn tên trong sổ điểm. */
export const closedAccount = (email: string | null | undefined) => Boolean(email?.endsWith("@khong-dung.invalid"));
export const shownEmail = (email: string | null | undefined) => (closedAccount(email) ? "Đã đóng tài khoản" : (email ?? ""));

export function givenName(fullName: string): string {
  const parts = fullName.trim().split(/\s+/);
  return parts[parts.length - 1] ?? fullName;
}

/** Tải tệp từ API rồi lưu về máy với tên cho trước. */
export async function download(path: string, filename: string): Promise<void> {
  const response = await send(path, {}, true);
  if (!response.ok) throw await failure(response);
  const url = URL.createObjectURL(await response.blob());
  const link = document.createElement("a");
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  link.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export function errorText(error: unknown, fallback = "Đã có lỗi. Thử lại."): string {
  return error instanceof ApiError ? error.message : fallback;
}
