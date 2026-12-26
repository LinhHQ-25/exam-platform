import { Link, NavLink } from "react-router-dom";

import { useAuth } from "../auth";
import Wordmark from "./Wordmark";

export default function SiteHeader() {
  const { user } = useAuth();
  return (
    <header className="site-header">
      <div className="container topbar">
        <Wordmark />
        <nav className="topnav" aria-label="Trang công khai">
          <Link to="/#gioi-thieu">Giới thiệu</Link>
          <Link to="/#thong-tin">Thông tin chung</Link>
          <NavLink to="/thi-thu">Làm thử</NavLink>
        </nav>
        <div className="topbar-actions">
          {user ? (
            <Link className="btn btn-primary btn-small" to="/tong-quan">
              Vào hệ thống
            </Link>
          ) : (
            <>
              <Link className="btn btn-quiet btn-small" to="/dang-nhap">
                Đăng nhập
              </Link>
              <Link className="btn btn-primary btn-small" to="/dang-ky">
                Đăng ký
              </Link>
            </>
          )}
        </div>
      </div>
    </header>
  );
}
