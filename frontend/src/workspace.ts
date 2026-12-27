import {
  BookOpenCheck,
  ClipboardList,
  FileStack,
  LayoutDashboard,
  MessageSquareWarning,
  NotebookPen,
  ScrollText,
  Settings,
  Timer,
  UserRoundCheck,
  Users,
  type LucideIcon,
} from "lucide-react";

import type { Role } from "./api";

export interface NavItem {
  to: string;
  label: string;
  /** Tên rút gọn cho thanh dưới của điện thoại. */
  short?: string;
  icon: LucideIcon;
}

/** Các trang đi cùng nhau, cách nhóm khác một khoảng. */
export interface NavGroup {
  title: string;
  items: NavItem[];
}

/** Trang mở đầu tiên sau khi đăng nhập. */
export const HOME: Record<Role, string> = {
  teacher: "/tong-quan",
  student: "/tong-quan",
  tutor: "/kiem-tra-nhanh",
  admin: "/duyet-giang-vien",
};

export const NAV: Record<Role, NavGroup[]> = {
  teacher: [
    {
      title: "Giảng dạy",
      items: [
        { to: "/tong-quan", label: "Tổng quan", icon: LayoutDashboard },
        { to: "/lop-hoc", label: "Lớp học phần", icon: Users },
        { to: "/bai-giao", label: "Bài đã giao", icon: ClipboardList },
        { to: "/kiem-tra-nhanh", label: "Kiểm tra nhanh", icon: Timer },
        { to: "/phuc-khao", label: "Phúc khảo", icon: MessageSquareWarning },
      ],
    },
    {
      title: "Soạn đề",
      items: [
        { to: "/hoc-phan", label: "Học phần và câu hỏi", icon: BookOpenCheck },
        { to: "/de-thi", label: "Đề thi", icon: FileStack },
      ],
    },
    { title: "Cá nhân", items: [{ to: "/tai-khoan", label: "Tài khoản", icon: Settings }] },
  ],
  tutor: [
    { title: "Giảng dạy", items: [{ to: "/kiem-tra-nhanh", label: "Kiểm tra nhanh", icon: Timer }] },
    { title: "Cá nhân", items: [{ to: "/tai-khoan", label: "Tài khoản", icon: Settings }] },
  ],
  admin: [
    {
      title: "Quản trị",
      items: [
        { to: "/duyet-giang-vien", label: "Duyệt giảng viên", short: "Duyệt", icon: UserRoundCheck },
        { to: "/quan-tri/tai-khoan", label: "Người dùng", icon: Users },
        { to: "/quan-tri/nhat-ky", label: "Nhật ký", icon: ScrollText },
      ],
    },
    { title: "Cá nhân", items: [{ to: "/tai-khoan", label: "Tài khoản", icon: Settings }] },
  ],
  student: [
    {
      title: "Học tập",
      items: [
        { to: "/tong-quan", label: "Tổng quan", icon: LayoutDashboard },
        { to: "/lop-hoc", label: "Lớp học phần", icon: Users },
        { to: "/bai-tap", label: "Bài được giao", icon: ClipboardList },
        { to: "/on-tap", label: "Ôn tập", icon: NotebookPen },
        { to: "/phuc-khao", label: "Phúc khảo", icon: MessageSquareWarning },
      ],
    },
    { title: "Cá nhân", items: [{ to: "/tai-khoan", label: "Tài khoản", icon: Settings }] },
  ],
};
