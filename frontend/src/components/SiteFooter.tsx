import { Link } from "react-router-dom";

import { PhotoSources } from "./Photo";
import Wordmark from "./Wordmark";

export default function SiteFooter() {
  return (
    <footer className="site-footer">
      <div className="container site-footer-inner">
        <div className="site-footer-brand">
          <Wordmark />
          <p>Hệ thống tổ chức kiểm tra trực tuyến cho lớp học phần đại học.</p>
        </div>
        <nav aria-label="Liên kết cuối trang" className="site-footer-links">
          <Link to="/#gioi-thieu">Giới thiệu</Link>
          <Link to="/#thong-tin">Thông tin chung</Link>
          <Link to="/thi-thu">Làm thử</Link>
          <Link to="/dang-nhap">Đăng nhập</Link>
          <Link to="/dang-ky">Đăng ký</Link>
          <a href="https://github.com/LinhHQ-25/exam-platform">Mã nguồn</a>
        </nav>
      </div>
      <div className="container site-footer-copy">
        <span>© 2026 Exam Platform</span>
        <PhotoSources />
      </div>
    </footer>
  );
}
