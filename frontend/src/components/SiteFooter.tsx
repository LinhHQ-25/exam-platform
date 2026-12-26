import { Link } from "react-router-dom";

import { PhotoSources } from "./Photo";
import Wordmark from "./Wordmark";

export default function SiteFooter() {
  return (
    <footer className="site-footer">
      <div className="site-footer-main">
        <div className="site-footer-brand">
          <Wordmark />
          <p>Hệ thống tổ chức kiểm tra trực tuyến cho lớp học phần đại học.</p>
        </div>
        <nav aria-label="Tìm hiểu">
          <h2>Tìm hiểu</h2>
          <Link to="/#gioi-thieu">Giới thiệu</Link>
          <Link to="/#thong-tin">Thông tin chung</Link>
          <Link to="/thi-thu">Làm thử</Link>
          <Link to="/vao-thi">Vào thi bằng mã</Link>
        </nav>
        <nav aria-label="Tài khoản">
          <h2>Tài khoản</h2>
          <Link to="/dang-nhap">Đăng nhập</Link>
          <Link to="/dang-ky">Đăng ký</Link>
          <Link to="/quen-mat-khau">Quên mật khẩu</Link>
        </nav>
        <nav aria-label="Dự án">
          <h2>Dự án</h2>
          <a href="https://github.com/LinhHQ-25/exam-platform">Mã nguồn</a>
          <a href="https://github.com/LinhHQ-25/exam-platform/blob/main/docs/bao-mat.md">Bảo mật</a>
        <Link to="/quyen-rieng-tu">Quyền riêng tư</Link>
        <Link to="/dieu-khoan">Điều khoản sử dụng</Link>
        </nav>
      </div>
      <div className="site-footer-copy">
        <span>© 2026 Exam Platform</span>
        <PhotoSources />
      </div>
    </footer>
  );
}
