# Exam Platform

Thư viện đề ôn tập và lớp học trực tuyến cho giáo viên, học sinh phổ thông.

## Chức năng

**Đã có**

- Đăng ký, đăng nhập, đổi mật khẩu, phân quyền giáo viên và học sinh
- Thư viện đề công khai: lọc theo lớp, môn, bộ sách, loại đề, tỉnh/thành, trường, giáo viên
- Ôn tập từng câu có lời giải, hoặc làm như bài kiểm tra có đồng hồ
- Lớp học: giáo viên tạo lớp và gửi mã hoặc đường dẫn mời, học sinh nhập mã để vào lớp; quản lý danh sách học sinh, đổi mã, sửa, xoá lớp

Thư viện đang dùng dữ liệu minh hoạ trong `frontend/src/data/library.ts`.

**Đang làm**

- Giao bài có hạn nộp cho lớp
- Ngân hàng câu hỏi, soạn đề, bảng điểm
- Công khai đề từ lớp học lên thư viện

## Công nghệ

FastAPI, PostgreSQL, SQLAlchemy, React, TypeScript, Vite

## Chạy trên máy (Windows)

1. Cài Python, Git và Docker Desktop.
2. Sao chép `.env.example` thành `.env`, đổi mật khẩu.
3. Mở Docker Desktop, rồi chạy `chay.bat`.
4. Mở http://127.0.0.1:8000 (tài liệu API: http://127.0.0.1:8000/api/docs)

Phát triển giao diện: trong thư mục `frontend`, chạy `npm install` rồi `npm run dev`, mở http://127.0.0.1:5173.
