import {
  Bell,
  BookOpen,
  ChevronDown,
  ClipboardList,
  Globe,
  House,
  KeyRound,
  LibraryBig,
  LogOut,
  Plus,
  Search,
  UserRound,
  Users,
  BookOpenCheck,
} from "lucide-react";
import { useEffect, useRef, useState, type FormEvent } from "react";
import { Link, NavLink, Outlet, useLocation, useNavigate } from "react-router-dom";

import { givenName, ROLE_LABEL, type User } from "../api";
import { useAuth } from "../auth";
import { NAV } from "../workspace";
import Modal from "./Modal";
import Popover from "./Popover";

function initial(user: User) {
  return givenName(user.full_name).charAt(0).toUpperCase();
}

function CreateActions({ isTeacher, onPick }: { isTeacher: boolean; onPick: () => void }) {
  if (!isTeacher) {
    return (
      <div className="menu">
        <Link to="/lop-hoc" className="menu-item" onClick={onPick}>
          <KeyRound className="ic" aria-hidden="true" />
          <span>
            Vào lớp bằng mã
            <small>Nhập mã lớp giáo viên gửi</small>
          </span>
        </Link>
        <Link to="/thu-vien" className="menu-item" onClick={onPick}>
          <LibraryBig className="ic" aria-hidden="true" />
          <span>
            Ôn tập một đề
            <small>Chọn đề trong thư viện</small>
          </span>
        </Link>
      </div>
    );
  }
  return (
    <div className="menu">
      <Link to="/lop-hoc?tao=1" className="menu-item" onClick={onPick}>
        <Users className="ic" aria-hidden="true" />
        <span>
          Lớp học mới
          <small>Tạo lớp và nhận mã lớp</small>
        </span>
      </Link>
      <span className="menu-item is-disabled" aria-disabled="true">
        <ClipboardList className="ic" aria-hidden="true" />
        <span>
          Giao bài
          <small>Sắp có</small>
        </span>
      </span>
      <span className="menu-item is-disabled" aria-disabled="true">
        <BookOpenCheck className="ic" aria-hidden="true" />
        <span>
          Thêm câu hỏi
          <small>Sắp có</small>
        </span>
      </span>
    </div>
  );
}

function Notifications() {
  return (
    <div className="notice-panel">
      <p className="notice-title">Thông báo</p>
      <div className="notice-empty">
        <Bell className="ic" aria-hidden="true" />
        <p>Chưa có thông báo mới.</p>
        <small>Bài được giao, bài nộp và nhắc hạn nộp sẽ hiện ở đây.</small>
      </div>
    </div>
  );
}

export default function AppShell() {
  const { user, logout } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const [query, setQuery] = useState("");
  const [sheet, setSheet] = useState<"create" | "me" | null>(null);
  const searchRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    function onKey(event: KeyboardEvent) {
      if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === "k") {
        event.preventDefault();
        searchRef.current?.focus();
      }
    }
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  useEffect(() => setSheet(null), [location.pathname]);

  if (!user) return null;
  const isTeacher = user.role === "teacher";
  const groups = NAV[user.role];

  function handleSearch(event: FormEvent) {
    event.preventDefault();
    const value = query.trim();
    navigate(value ? `/thu-vien?q=${encodeURIComponent(value)}` : "/thu-vien");
  }

  const tabClass = ({ isActive }: { isActive: boolean }) => (isActive ? "tab is-active" : "tab");

  return (
    <div className="app">
      <a className="skip-link" href="#noi-dung">
        Bỏ qua đến nội dung
      </a>

      <aside className="app-side">
        <Link to="/" className="app-brand">
          <span className="app-mark" aria-hidden="true">
            <BookOpen className="ic" />
          </span>
          Exam Platform
        </Link>
        <nav className="app-nav" aria-label="Điều hướng chính">
          {groups.map((group) => (
            <div key={group.title} className="app-nav-group">
              <p className="app-nav-title">{group.title}</p>
              {group.items.map((item) => (
                <NavLink key={item.to} to={item.to} className="app-nav-link">
                  <item.icon className="ic" aria-hidden="true" />
                  <span className="app-nav-label">{item.label}</span>
                  {item.soon && <span className="app-nav-soon">Sắp có</span>}
                </NavLink>
              ))}
            </div>
          ))}
        </nav>
        <div className="app-tip">
          {isTeacher ? (
            <>
              <p className="app-tip-title">Mời học sinh vào lớp</p>
              <p>Gửi mã lớp hoặc đường dẫn mời qua Zalo, học sinh bấm là vào.</p>
              <Link to="/lop-hoc">Xem mã lớp</Link>
            </>
          ) : (
            <>
              <p className="app-tip-title">Ôn mỗi ngày một đề</p>
              <p>Đề công khai của thầy cô được xếp theo lớp, môn và trường.</p>
              <Link to="/thu-vien">Mở thư viện</Link>
            </>
          )}
        </div>
      </aside>

      <div className="app-main">
        <header className="app-top">
          <Link to="/" className="app-brand app-brand-compact" aria-label="Exam Platform, về trang chủ">
            <span className="app-mark" aria-hidden="true">
              <BookOpen className="ic" />
            </span>
          </Link>
          <form className="app-search" role="search" onSubmit={handleSearch}>
            <Search className="ic" aria-hidden="true" />
            <label className="sr-only" htmlFor="app-search">
              Tìm đề trong thư viện
            </label>
            <input
              id="app-search"
              ref={searchRef}
              type="search"
              placeholder="Tìm đề, chương, giáo viên trong thư viện"
              value={query}
              onChange={(event) => setQuery(event.target.value)}
            />
            <kbd aria-hidden="true">Ctrl K</kbd>
          </form>
          <div className="app-top-actions">
            <Link to="/thu-vien" className="icon-button app-search-mobile" aria-label="Tìm đề trong thư viện">
              <Search className="ic" aria-hidden="true" />
            </Link>
            <div className="app-create">
              <Popover
                label={isTeacher ? "Tạo mới" : "Vào lớp hoặc ôn tập"}
                buttonClassName="btn btn-primary btn-small"
                button={
                  <>
                    <Plus className="ic" aria-hidden="true" />
                    {isTeacher ? "Tạo mới" : "Bắt đầu"}
                  </>
                }
              >
                {(close) => <CreateActions isTeacher={isTeacher} onPick={close} />}
              </Popover>
            </div>
            <Popover
              label="Thông báo"
              buttonClassName="icon-button"
              button={<Bell className="ic" aria-hidden="true" />}
            >
              {() => <Notifications />}
            </Popover>
            <div className="app-user">
              <Popover
                label="Tài khoản của bạn"
                buttonClassName="user-button"
                button={
                  <>
                    <span className="avatar" aria-hidden="true">
                      {initial(user)}
                    </span>
                    <span className="user-button-text">
                      {user.full_name}
                      <small>{ROLE_LABEL[user.role]}</small>
                    </span>
                    <ChevronDown className="ic ic-small" aria-hidden="true" />
                  </>
                }
              >
                {(close) => (
                  <div className="menu">
                    <p className="menu-head">
                      {user.full_name}
                      <small>{user.email}</small>
                    </p>
                    <Link to="/tai-khoan" className="menu-item" onClick={close}>
                      <UserRound className="ic" aria-hidden="true" />
                      <span>Tài khoản</span>
                    </Link>
                    <Link to="/" className="menu-item" onClick={close}>
                      <Globe className="ic" aria-hidden="true" />
                      <span>Trang chủ công khai</span>
                    </Link>
                    <button type="button" className="menu-item" onClick={logout}>
                      <LogOut className="ic" aria-hidden="true" />
                      <span>Đăng xuất</span>
                    </button>
                  </div>
                )}
              </Popover>
            </div>
          </div>
        </header>

        <main className="app-content" id="noi-dung" tabIndex={-1}>
          <Outlet />
        </main>
      </div>

      <nav className="tabbar" aria-label="Điều hướng nhanh">
        <NavLink to="/tong-quan" className={tabClass}>
          <House className="ic" aria-hidden="true" />
          Trang chủ
        </NavLink>
        <NavLink to="/lop-hoc" className={tabClass}>
          <Users className="ic" aria-hidden="true" />
          Lớp học
        </NavLink>
        <button type="button" className="tab tab-create" onClick={() => setSheet("create")} aria-label={isTeacher ? "Tạo mới" : "Bắt đầu"}>
          <span className="tab-fab" aria-hidden="true">
            <Plus className="ic" />
          </span>
        </button>
        <NavLink to="/thu-vien" className={tabClass}>
          <LibraryBig className="ic" aria-hidden="true" />
          Thư viện
        </NavLink>
        <button type="button" className={sheet === "me" ? "tab is-active" : "tab"} onClick={() => setSheet("me")}>
          <UserRound className="ic" aria-hidden="true" />
          Tôi
        </button>
      </nav>

      <Modal open={sheet === "create"} title={isTeacher ? "Tạo mới" : "Bắt đầu"} variant="sheet" onClose={() => setSheet(null)}>
        <CreateActions isTeacher={isTeacher} onPick={() => setSheet(null)} />
      </Modal>

      <Modal open={sheet === "me"} title={user.full_name} variant="sheet" onClose={() => setSheet(null)}>
        <div className="menu">
          {groups
            .flatMap((group) => group.items)
            .filter((item) => !["/tong-quan", "/lop-hoc", "/thu-vien"].includes(item.to))
            .map((item) => (
              <Link key={item.to} to={item.to} className="menu-item">
                <item.icon className="ic" aria-hidden="true" />
                <span>
                  {item.label}
                  {item.soon && <small>Sắp có</small>}
                </span>
              </Link>
            ))}
          <button type="button" className="menu-item" onClick={logout}>
            <LogOut className="ic" aria-hidden="true" />
            <span>Đăng xuất</span>
          </button>
        </div>
      </Modal>
    </div>
  );
}
