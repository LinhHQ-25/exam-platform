import { Link, NavLink } from "react-router-dom";

import { useAuth } from "../auth";
import { HOME } from "../workspace";
import Wordmark from "./Wordmark";

export default function SiteHeader() {
  const { user } = useAuth();
  return (
    <header className="site-header">
      <Wordmark />
      <nav className="site-nav" aria-label="Trang công khai">
        <Link to="/#gioi-thieu">Giới thiệu</Link>
        <Link to="/#thong-tin">Thông tin chung</Link>
        <NavLink to="/thi-thu">Làm thử</NavLink>
        <Link to="/vao-thi">Vào thi bằng mã</Link>
      </nav>
      <div className="site-actions">
        {user ? (
          <Link className="btn btn-primary" to={HOME[user.role]}>
            Vào hệ thống
          </Link>
        ) : (
          <>
            <Link className="btn btn-quiet" to="/dang-nhap">
              Đăng nhập
            </Link>
            <Link className="btn btn-primary site-join" to="/dang-ky">
              Đăng ký
            </Link>
          </>
        )}
      </div>
    </header>
  );
}
