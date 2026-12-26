import { api } from "./api";
import type * as T from "./api-types";

export type AdminUser = T.AdminUserRow;
export type LogRow = T.LogRow;
export type SystemStatus = T.SystemStatus;

function query(params: Record<string, string | number | boolean | undefined>): string {
  const search = new URLSearchParams();
  for (const [key, value] of Object.entries(params)) if (value !== undefined && value !== "") search.set(key, String(value));
  return search.toString();
}

const act = (id: number, action: string, json?: unknown) => api<AdminUser>(`/admin/users/${id}/${action}`, { method: "POST", json });

export const adminApi = {
  users: (params: { q?: string; role?: string; locked?: boolean; offset?: number; limit?: number }) => api<T.Page<AdminUser>>(`/admin/users?${query(params)}`),
  lock: (id: number, reason: string) => act(id, "lock", { reason }),
  unlock: (id: number) => act(id, "unlock"),
  role: (id: number, role: string) => act(id, "role", { role }),
  confirmEmail: (id: number) => act(id, "confirm-email"),
  dropSecondFactor: (id: number) => act(id, "second-factor/reset"),
  resetLink: (id: number) => api<T.ResetLinkOut>(`/admin/users/${id}/reset-link`, { method: "POST" }),
  logs: (params: { user_id?: number; action?: string; offset?: number; limit?: number }) => api<T.Page<LogRow>>(`/admin/logs?${query(params)}`),
  status: () => api<SystemStatus>("/admin/status"),
};

/** Tên các thao tác trong nhật ký, viết theo cách người đọc hiểu được. */
export const ACTION_LABEL: Record<string, string> = {
  register: "Đăng ký tài khoản",
  login: "Đăng nhập",
  login_failed: "Đăng nhập sai mật khẩu",
  second_factor_failed: "Nhập sai mã hai lớp",
  second_factor_on: "Bật xác thực hai lớp",
  second_factor_off: "Tắt xác thực hai lớp",
  second_factor_reset: "Tắt hộ xác thực hai lớp",
  recovery_code_used: "Dùng mã khôi phục",
  session_closed: "Đăng xuất một thiết bị",
  sessions_closed: "Đăng xuất các thiết bị khác",
  password_changed: "Đổi mật khẩu",
  password_reset_requested: "Xin mã đặt lại mật khẩu",
  password_reset_issued: "Cấp đường dẫn đặt lại mật khẩu",
  password_reset: "Đặt lại mật khẩu",
  profile_changed: "Sửa thông tin cá nhân",
  email_verified: "Xác nhận email",
  email_changed: "Đổi email",
  email_waived: "Xác nhận hộ email",
  data_exported: "Tải dữ liệu cá nhân",
  account_locked: "Khoá tài khoản",
  account_unlocked: "Mở khoá tài khoản",
  account_closed: "Đóng tài khoản",
  admin_created: "Tạo quản trị viên",
  role_changed: "Đổi vai trò",
  teacher_requested: "Gửi minh chứng giảng viên",
  teacher_approved: "Duyệt giảng viên",
  teacher_rejected: "Từ chối giảng viên",
  teacher_code_used: "Dùng mã giảng viên",
  proof_viewed: "Mở tệp minh chứng",
  class_archived: "Lưu trữ lớp",
  class_restored: "Mở lại lớp",
  class_deleted: "Xoá lớp",
  member_removed: "Xoá sinh viên khỏi lớp",
  course_deleted: "Xoá học phần",
  document_deleted: "Xoá tài liệu",
  exam_deleted: "Xoá đề",
  questions_imported: "Nhập nhiều câu hỏi",
  key_changed: "Đổi đáp án",
  assignment_created: "Giao bài",
  assignment_changed: "Sửa bài giao",
  assignment_closed: "Đóng bài",
  assignment_deleted: "Xoá bài giao",
  attempt_extended: "Cộng giờ cho sinh viên",
  attempt_reopened: "Mở lại bài đã nộp",
  graded: "Chấm tự luận",
  ai_requested: "Gửi AI chấm lại",
  appeal_resolved: "Trả lời phúc khảo",
  integrity_reviewed: "Kết luận đối chiếu bài",
  scores_exported: "Xuất bảng điểm",
  quick_opened: "Mở phòng kiểm tra nhanh",
  quick_deleted: "Xoá bài kiểm tra nhanh",
  quick_key_changed: "Đổi đáp án kiểm tra nhanh",
  quick_entry_removed: "Mời ra khỏi phòng",
  quick_entry_reopened: "Cho học sinh làm tiếp",
};
