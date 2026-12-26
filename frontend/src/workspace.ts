import {
  BookOpenCheck,
  ClipboardList,
  FileStack,
  LayoutDashboard,
  MessageSquareWarning,
  NotebookPen,
  Settings,
  Users,
  type LucideIcon,
} from "lucide-react";

import type { Role } from "./api";

export interface NavItem {
  to: string;
  label: string;
  icon: LucideIcon;
}

export interface NavGroup {
  title: string;
  items: NavItem[];
}

export const NAV: Record<Role, NavGroup[]> = {
  teacher: [
    {
      title: "Giảng dạy",
      items: [
        { to: "/tong-quan", label: "Tổng quan", icon: LayoutDashboard },
        { to: "/lop-hoc", label: "Lớp học phần", icon: Users },
        { to: "/bai-giao", label: "Bài đã giao", icon: ClipboardList },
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
