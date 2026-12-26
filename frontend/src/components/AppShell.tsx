import {
  BookOpenCheck,
  ChevronDown,
  ClipboardList,
  FileStack,
  Globe,
  House,
  KeyRound,
  LibraryBig,
  LogOut,
  NotebookPen,
  Plus,
  Timer,
  UserRound,
  Users,
} from "lucide-react";
import { Suspense, useEffect, useState } from "react";
import { Link, NavLink, Outlet, useLocation } from "react-router-dom";

import { givenName, ROLE_LABEL, type User } from "../api";
import { useAuth } from "../auth";
import { CLASSES_CHANGED, classesApi } from "../classes";
import { useLoad } from "../useLoad";
import { HOME, NAV } from "../workspace";
import Modal from "./Modal";
import NoticeBell from "./NoticeBell";
import PageLoading from "./PageLoading";
import Popover from "./Popover";
import Wordmark from "./Wordmark";
import QuickFind from "./QuickFind";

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
            <small>Mã lớp do giảng viên cung cấp</small>
          </span>
        </Link>
        <Link to="/bai-tap" className="menu-item" onClick={onPick}>
          <ClipboardList className="ic" aria-hidden="true" />
          <span>
            Làm bài được giao
            <small>Các bài đang mở</small>
          </span>
        </Link>
        <Link to="/on-tap" className="menu-item" onClick={onPick}>
          <NotebookPen className="ic" aria-hidden="true" />
          <span>
            Ôn tập
            <small>Đề đã đóng được mở để ôn tập</small>
          </span>
        </Link>
      </div>
    );
  }
  return (
    <div className="menu">
      <Link to="/de-thi/moi" className="menu-item" onClick={onPick}>
        <FileStack className="ic" aria-hidden="true" />
        <span>
          Soạn đề mới
          <small>Chọn từ ngân hàng hoặc rút theo ma trận</small>
        </span>
      </Link>
      <Link to="/kiem-tra-nhanh/moi" className="menu-item" onClick={onPick}>
        <Timer className="ic" aria-hidden="true" />
        <span>
          Kiểm tra nhanh
          <small>Dán đề, gửi mã, người làm không cần tài khoản</small>
        </span>
      </Link>
      <Link to="/hoc-phan" className="menu-item" onClick={onPick}>
        <BookOpenCheck className="ic" aria-hidden="true" />
        <span>
          Thêm câu hỏi
          <small>Gõ từng câu, lấy từ Word, Excel hoặc nhờ AI soạn nháp</small>
        </span>
      </Link>
      <Link to="/lop-hoc?tao=1" className="menu-item" onClick={onPick}>
        <Users className="ic" aria-hidden="true" />
        <span>
          Lớp học phần mới
          <small>Tạo lớp và nhận mã lớp</small>
        </span>
      </Link>
      <Link to="/hoc-phan?tao=1" className="menu-item" onClick={onPick}>
        <LibraryBig className="ic" aria-hidden="true" />
        <span>
          Học phần mới
          <small>Nơi chứa câu hỏi, tài liệu và đề</small>
        </span>
      </Link>
    </div>
  );
}

export default function AppShell() {
  const { user, logout } = useAuth();
  const location = useLocation();
  const [sheet, setSheet] = useState<"create" | "me" | null>(null);

  const inSchool = user?.role === "teacher" || user?.role === "student";
  const classes = useLoad(() => (inSchool ? classesApi.list() : Promise.resolve([])), [user?.id, inSchool]);
  const reloadClasses = classes.reload;
  useEffect(() => {
    const again = () => void reloadClasses();
    window.addEventListener(CLASSES_CHANGED, again);
    return () => window.removeEventListener(CLASSES_CHANGED, again);
  }, [reloadClasses]);

  useEffect(() => setSheet(null), [location.pathname]);

  if (!user) return null;
  const current = (classes.data ?? []).filter((item) => !item.archived);
  const isTeacher = user.role === "teacher";
  const groups = NAV[user.role];
  const home = HOME[user.role];
  // Thanh dưới trên điện thoại: hai bên nút giữa là các trang mở nhiều nhất của từng vai trò.
  const tabs = inSchool ? ["/tong-quan", "/lop-hoc", isTeacher ? "/bai-giao" : "/bai-tap"] : groups[0].items.map((item) => item.to);

  const tabClass = ({ isActive }: { isActive: boolean }) => (isActive ? "tab is-active" : "tab");

  return (
    <div className="app">
      <a className="skip-link" href="#noi-dung">
        Bỏ qua đến nội dung
      </a>

      <aside className="app-side">
        <div className="app-brand">
          <Wordmark to={home} />
        </div>
        <nav className="app-nav" aria-label="Điều hướng chính">
          {groups.map((group) => (
            <div key={group.title} className="app-nav-group">
              <p className="app-nav-title">{group.title}</p>
              {group.items.map((item) => (
                <NavLink key={item.to} to={item.to} className="app-nav-link">
                  <item.icon className="ic" aria-hidden="true" />
                  <span className="app-nav-label">{item.label}</span>
                </NavLink>
              ))}
            </div>
          ))}
          {current.length > 0 && (
            <div className="app-nav-group">
              <p className="app-nav-title">Lớp học phần</p>
              {current.slice(0, 6).map((item) => (
                <NavLink key={item.id} to={`/lop-hoc/${item.id}`} className="app-nav-link app-nav-class">
                  <span className="nav-dot" aria-hidden="true" />
                  <span className="app-nav-label">{item.name}</span>
                  <span className="app-nav-count">{item.student_count}</span>
                </NavLink>
              ))}
            </div>
          )}
        </nav>
        <div className="app-side-user">
          <span className="avatar" aria-hidden="true">
            {initial(user)}
          </span>
          <span className="app-side-user-text">
            <b>{user.full_name}</b>
            <small>{ROLE_LABEL[user.role]}</small>
          </span>
        </div>
      </aside>

      <div className="app-main">
        <header className="app-top">
          <div className="app-brand-compact">
            <Wordmark to={home} />
          </div>
          <QuickFind role={user.role} />
          <div className="app-top-actions">
            <div className="app-create">
              {inSchool && <Popover
                label={isTeacher ? "Tạo mới" : "Truy cập nhanh"}
                buttonClassName="btn btn-primary btn-small"
                button={
                  <>
                    <Plus className="ic" aria-hidden="true" />
                    {isTeacher ? "Tạo mới" : "Truy cập nhanh"}
                  </>
                }
              >
                {(close) => <CreateActions isTeacher={isTeacher} onPick={close} />}
              </Popover>}
            </div>
            <NoticeBell userId={user.id} />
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
                      <span>Trang giới thiệu</span>
                    </Link>
                    <button type="button" className="menu-item" onClick={() => void logout()}>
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
          <Suspense fallback={<PageLoading inline />}>
            <Outlet />
          </Suspense>
        </main>
      </div>

      <nav className={inSchool ? "tabbar" : user.role === "tutor" ? "tabbar tabbar-3" : "tabbar tabbar-4"} aria-label="Điều hướng nhanh">
        {inSchool ? (
          <>
            <NavLink to="/tong-quan" className={tabClass}>
              <House className="ic" aria-hidden="true" />
              Tổng quan
            </NavLink>
            <NavLink to="/lop-hoc" className={tabClass}>
              <Users className="ic" aria-hidden="true" />
              Lớp học
            </NavLink>
          </>
        ) : (
          groups[0].items.map((item) => (
            <NavLink key={item.to} to={item.to} className={tabClass}>
              <item.icon className="ic" aria-hidden="true" />
              {item.short ?? item.label}
            </NavLink>
          ))
        )}
        {user.role === "tutor" && (
          <Link className="tab tab-create" to="/kiem-tra-nhanh/moi" aria-label="Tạo bài kiểm tra">
            <span className="tab-fab" aria-hidden="true">
              <Plus className="ic" />
            </span>
          </Link>
        )}
        {inSchool && <button type="button" className="tab tab-create" onClick={() => setSheet("create")} aria-label={isTeacher ? "Tạo mới" : "Truy cập nhanh"}>
          <span className="tab-fab" aria-hidden="true">
            <Plus className="ic" />
          </span>
        </button>}
        {inSchool && <NavLink to={isTeacher ? "/bai-giao" : "/bai-tap"} className={tabClass}>
          <ClipboardList className="ic" aria-hidden="true" />
          Bài giao
        </NavLink>}
        <button type="button" className={sheet === "me" ? "tab is-active" : "tab"} onClick={() => setSheet("me")}>
          <UserRound className="ic" aria-hidden="true" />
          Tôi
        </button>
      </nav>

      <Modal open={sheet === "create"} title={isTeacher ? "Tạo mới" : "Truy cập nhanh"} variant="sheet" onClose={() => setSheet(null)}>
        <CreateActions isTeacher={isTeacher} onPick={() => setSheet(null)} />
      </Modal>

      <Modal open={sheet === "me"} title={user.full_name} variant="sheet" onClose={() => setSheet(null)}>
        <div className="menu">
          {groups
            .flatMap((group) => group.items)
            .filter((item) => !tabs.includes(item.to))
            .map((item) => (
              <Link key={item.to} to={item.to} className="menu-item">
                <item.icon className="ic" aria-hidden="true" />
                <span>{item.label}</span>
              </Link>
            ))}
          <button type="button" className="menu-item" onClick={() => void logout()}>
            <LogOut className="ic" aria-hidden="true" />
            <span>Đăng xuất</span>
          </button>
        </div>
      </Modal>
    </div>
  );
}
