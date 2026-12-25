import type { ReactNode } from "react";
import { Navigate, Route, Routes, useLocation } from "react-router-dom";

import { useAuth } from "./auth";
import AppShell from "./components/AppShell";
import PageLoading from "./components/PageLoading";
import PublicLayout from "./components/PublicLayout";
import AccountPage from "./pages/Account";
import ClassDetailPage from "./pages/ClassDetail";
import ClassesPage from "./pages/Classes";
import ComingSoonPage from "./pages/ComingSoon";
import DashboardPage from "./pages/Dashboard";
import HomePage from "./pages/Home";
import LibraryPage from "./pages/Library";
import LoginPage from "./pages/Login";
import NotFoundPage from "./pages/NotFound";
import PracticePage from "./pages/Practice";
import RegisterPage from "./pages/Register";
import SetDetailPage from "./pages/SetDetail";
import TeacherProfilePage from "./pages/TeacherProfile";
import TeachersPage from "./pages/Teachers";
import { COMING_SOON } from "./workspace";

function RequireAuth({ children }: { children: ReactNode }) {
  const { user, loading } = useAuth();
  const location = useLocation();
  if (loading) return <PageLoading />;
  if (!user) return <Navigate to="/dang-nhap" replace state={{ from: location.pathname + location.search }} />;
  return children;
}

function GuestOnly({ children }: { children: ReactNode }) {
  const { user, loading } = useAuth();
  const location = useLocation();
  if (loading) return <PageLoading />;
  if (user) {
    const from = (location.state as { from?: string } | null)?.from ?? "/tong-quan";
    return <Navigate to={from} replace />;
  }
  return children;
}

export default function App() {
  return (
    <Routes>
      <Route element={<PublicLayout />}>
        <Route path="/" element={<HomePage />} />
        <Route path="/thu-vien" element={<LibraryPage />} />
        <Route path="/de/:id" element={<SetDetailPage />} />
        <Route path="/giao-vien" element={<TeachersPage />} />
        <Route path="/giao-vien/:id" element={<TeacherProfilePage />} />
      </Route>
      <Route path="/de/:id/:mode" element={<PracticePage />} />
      <Route path="/dang-nhap" element={<GuestOnly><LoginPage /></GuestOnly>} />
      <Route path="/dang-ky" element={<GuestOnly><RegisterPage /></GuestOnly>} />
      <Route element={<RequireAuth><AppShell /></RequireAuth>}>
        <Route path="/tong-quan" element={<DashboardPage />} />
        <Route path="/tai-khoan" element={<AccountPage />} />
        <Route path="/lop-hoc" element={<ClassesPage />} />
        <Route path="/lop-hoc/:id" element={<ClassDetailPage />} />
        {Object.entries(COMING_SOON).map(([path, page]) => (
          <Route key={path} path={path} element={<ComingSoonPage {...page} />} />
        ))}
      </Route>
      <Route path="*" element={<NotFoundPage />} />
    </Routes>
  );
}
