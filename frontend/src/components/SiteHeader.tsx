import { useState, type FormEvent } from "react";
import { Link, NavLink, useLocation, useNavigate } from "react-router-dom";

import { useAuth } from "../auth";
import { GRADES } from "../data/library";
import Wordmark from "./Wordmark";

export default function SiteHeader() {
  const { user } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const params = new URLSearchParams(location.search);
  const [query, setQuery] = useState(params.get("q") ?? "");
  const currentGrade = location.pathname === "/thu-vien" ? params.get("lop") : null;

  function handleSearch(event: FormEvent) {
    event.preventDefault();
    const value = query.trim();
    navigate(value ? `/thu-vien?q=${encodeURIComponent(value)}` : "/thu-vien");
  }

  return (
    <header className="site-header">
      <div className="container topbar">
        <Wordmark />
        <form className="topbar-search" role="search" onSubmit={handleSearch}>
          <label className="sr-only" htmlFor="site-search">
            Tìm đề ôn tập
          </label>
          <input
            id="site-search"
            type="search"
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            placeholder="Tìm đề, chương, môn học hoặc giáo viên"
          />
          <button type="submit">Tìm</button>
        </form>
        <div className="topbar-actions">
          {user ? (
            <Link className="btn btn-primary btn-small" to="/tong-quan">
              Vào trang của tôi
            </Link>
          ) : (
            <>
              <Link className="btn btn-quiet btn-small topbar-login" to="/dang-nhap">
                Đăng nhập
              </Link>
              <Link className="btn btn-primary btn-small" to="/dang-ky">
                Đăng ký
              </Link>
            </>
          )}
        </div>
      </div>
      <nav className="catbar" aria-label="Danh mục đề">
        <div className="container catbar-inner">
          <NavLink to="/thu-vien" end className={() => (location.pathname === "/thu-vien" && !currentGrade ? "active" : "")}>
            Tất cả đề
          </NavLink>
          {GRADES.map((grade) => (
            <Link
              key={grade}
              to={`/thu-vien?lop=${grade}`}
              className={currentGrade === String(grade) ? "active" : ""}
              aria-current={currentGrade === String(grade) ? "page" : undefined}
            >
              Lớp {grade}
            </Link>
          ))}
          <NavLink to="/giao-vien">Giáo viên</NavLink>
        </div>
      </nav>
    </header>
  );
}
