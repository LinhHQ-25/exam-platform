import {
  BookOpenCheck,
  ChartColumn,
  ClipboardList,
  GraduationCap,
  LayoutDashboard,
  LibraryBig,
  Settings,
  Users,
  type LucideIcon,
} from "lucide-react";

import type { Role } from "./api";
import type { ComingSoonProps } from "./pages/ComingSoon";

export interface NavItem {
  to: string;
  label: string;
  icon: LucideIcon;
  soon?: boolean;
}

export interface NavGroup {
  title: string;
  items: NavItem[];
}

export const NAV: Record<Role, NavGroup[]> = {
  teacher: [
    {
      title: "Dạy học",
      items: [
        { to: "/tong-quan", label: "Tổng quan", icon: LayoutDashboard },
        { to: "/lop-hoc", label: "Lớp học", icon: Users },
        { to: "/giao-bai", label: "Giao bài", icon: ClipboardList, soon: true },
        { to: "/ngan-hang", label: "Ngân hàng câu hỏi", icon: BookOpenCheck, soon: true },
        { to: "/bang-diem", label: "Bảng điểm", icon: ChartColumn, soon: true },
      ],
    },
    {
      title: "Cộng đồng",
      items: [
        { to: "/thu-vien", label: "Thư viện đề", icon: LibraryBig },
        { to: "/giao-vien", label: "Giáo viên", icon: GraduationCap },
      ],
    },
    { title: "Cá nhân", items: [{ to: "/tai-khoan", label: "Tài khoản", icon: Settings }] },
  ],
  student: [
    {
      title: "Học tập",
      items: [
        { to: "/tong-quan", label: "Tổng quan", icon: LayoutDashboard },
        { to: "/lop-hoc", label: "Lớp học", icon: Users },
        { to: "/bai-tap", label: "Bài được giao", icon: ClipboardList, soon: true },
        { to: "/ket-qua", label: "Kết quả", icon: ChartColumn, soon: true },
      ],
    },
    {
      title: "Ôn tập",
      items: [
        { to: "/thu-vien", label: "Thư viện đề", icon: LibraryBig },
        { to: "/giao-vien", label: "Giáo viên", icon: GraduationCap },
      ],
    },
    { title: "Cá nhân", items: [{ to: "/tai-khoan", label: "Tài khoản", icon: Settings }] },
  ],
};

export const COMING_SOON: Record<string, ComingSoonProps> = {
  "/giao-bai": {
    title: "Giao bài",
    description: "Giao bài kiểm tra hoặc bài tập cho một hay nhiều lớp.",
    items: [
      "Chọn đề, chọn lớp, đặt giờ mở, giờ đóng và thời lượng",
      "Theo dõi ai đã nộp, ai chưa nộp theo thời gian thực",
      "Chọn công khai đề lên thư viện sau khi đề đóng",
    ],
  },
  "/ngan-hang": {
    title: "Ngân hàng câu hỏi",
    description: "Kho câu hỏi riêng của giáo viên để soạn đề nhanh.",
    items: [
      "Thêm câu hỏi trắc nghiệm theo môn, chương và độ khó",
      "Lọc, tìm và chọn câu để đưa vào đề",
      "Nhập nhiều câu hỏi cùng lúc từ file",
    ],
  },
  "/bang-diem": {
    title: "Bảng điểm",
    description: "Điểm của từng học sinh theo từng bài đã giao.",
    items: ["Bảng điểm theo lớp và theo bài", "Xem bài làm chi tiết của từng học sinh", "Xuất bảng điểm ra file Excel"],
  },
  "/bai-tap": {
    title: "Bài được giao",
    description: "Tất cả bài kiểm tra và bài tập của các lớp bạn đang học.",
    items: [
      "Danh sách bài cần làm, sắp xếp theo hạn nộp",
      "Làm bài có đồng hồ, đáp án tự lưu khi mất mạng",
      "Nhắc nhở khi sắp đến hạn",
    ],
  },
  "/ket-qua": {
    title: "Kết quả",
    description: "Điểm và lời giải của các bài bạn đã làm.",
    items: ["Điểm từng bài sau khi giáo viên đóng đề", "Xem lại câu đúng, câu sai kèm lời giải", "Lịch sử ôn tập trong thư viện đề"],
  },
};
