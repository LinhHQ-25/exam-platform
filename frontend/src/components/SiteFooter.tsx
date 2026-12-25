import { Link } from "react-router-dom";

import Wordmark from "./Wordmark";

export default function SiteFooter() {
  return (
    <footer className="site-footer">
      <div className="container site-footer-grid">
        <div className="site-footer-brand">
          <Wordmark light />
          <p>Thư viện đề ôn tập và lớp học trực tuyến cho giáo viên, học sinh phổ thông.</p>
        </div>
        <div>
          <h2>Ôn tập</h2>
          <ul>
            <li>
              <Link to="/thu-vien">Thư viện đề</Link>
            </li>
            <li>
              <Link to="/thu-vien?lop=12">Đề lớp 12</Link>
            </li>
            <li>
              <Link to="/giao-vien">Giáo viên chia sẻ đề</Link>
            </li>
          </ul>
        </div>
        <div>
          <h2>Tài khoản</h2>
          <ul>
            <li>
              <Link to="/dang-nhap">Đăng nhập</Link>
            </li>
            <li>
              <Link to="/dang-ky">Đăng ký học sinh</Link>
            </li>
            <li>
              <Link to="/dang-ky?vai-tro=giao-vien">Đăng ký giáo viên</Link>
            </li>
          </ul>
        </div>
        <div>
          <h2>Dự án</h2>
          <ul>
            <li>
              <a href="https://github.com/LinhHQ-25/exam-platform">Mã nguồn trên GitHub</a>
            </li>
            <li>Dự án cá nhân của Hồ Quang Linh</li>
          </ul>
        </div>
      </div>
    </footer>
  );
}
