import { lazy, Suspense, type ReactNode } from "react";
import { Navigate, Route, Routes, useLocation } from "react-router-dom";

import type { Role } from "./api";
import { useAuth } from "./auth";
import AppShell from "./components/AppShell";
import PageLoading from "./components/PageLoading";
import PublicLayout from "./components/PublicLayout";
import AccountPage from "./pages/Account";
import AppealsPage from "./pages/Appeals";
import AssignmentIntroPage from "./pages/AssignmentIntro";
import ClassDetailPage from "./pages/ClassDetail";
import ClassesPage from "./pages/Classes";
import CoursesPage from "./pages/Courses";
import DashboardPage from "./pages/Dashboard";
import ExamsPage from "./pages/Exams";
import ForgotPasswordPage from "./pages/ForgotPassword";
import HomePage from "./pages/Home";
import LoginPage from "./pages/Login";
import NotFoundPage from "./pages/NotFound";
import RegisterPage from "./pages/Register";
import ResetPasswordPage from "./pages/ResetPassword";
import ResultPage from "./pages/Result";
import ReviewSetsPage from "./pages/ReviewSets";
import StudentAssignmentsPage from "./pages/StudentAssignments";
import TeacherAssignmentsPage from "./pages/TeacherAssignments";
import TryOutPage from "./pages/TryOut";

// Trang nặng chỉ tải khi mở tới. Sinh viên không phải tải phần soạn đề và thống kê của giảng viên.
const AssignmentMonitorPage = lazy(() => import("./pages/AssignmentMonitor"));
const AssignmentStatsPage = lazy(() => import("./pages/AssignmentStats"));
const AttemptReviewPage = lazy(() => import("./pages/AttemptReview"));
const CompareAttemptsPage = lazy(() => import("./pages/CompareAttempts"));
const CourseDetailPage = lazy(() => import("./pages/CourseDetail"));
const EditExamPage = lazy(() => import("./pages/ExamBuilder").then((page) => ({ default: page.EditExamPage })));
const NewExamPage = lazy(() => import("./pages/ExamBuilder").then((page) => ({ default: page.NewExamPage })));
const IntegrityPage = lazy(() => import("./pages/Integrity"));
const DemoPracticePage = lazy(() => import("./pages/Practice").then((page) => ({ default: page.DemoPracticePage })));
const ReviewPracticePage = lazy(() => import("./pages/Practice").then((page) => ({ default: page.ReviewPracticePage })));
const TakeExamPage = lazy(() => import("./pages/TakeExam"));

function RequireAuth({ children, role }: { children: ReactNode; role?: Role }) {
  const { user, loading } = useAuth();
  const location = useLocation();
  if (loading) return <PageLoading />;
  if (!user) return <Navigate to="/dang-nhap" replace state={{ from: location.pathname + location.search }} />;
  if (role && user.role !== role) return <Navigate to="/tong-quan" replace />;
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

const teacher = (page: ReactNode) => <RequireAuth role="teacher">{page}</RequireAuth>;
const student = (page: ReactNode) => <RequireAuth role="student">{page}</RequireAuth>;

export default function App() {
  return (
    <Suspense fallback={<PageLoading />}>
    <Routes>
      <Route element={<PublicLayout />}>
        <Route path="/" element={<HomePage />} />
        <Route path="/thi-thu" element={<TryOutPage />} />
      </Route>
      <Route path="/thi-thu/:id/:mode" element={<DemoPracticePage />} />
      <Route path="/dang-nhap" element={<GuestOnly><LoginPage /></GuestOnly>} />
      <Route path="/dang-ky" element={<GuestOnly><RegisterPage /></GuestOnly>} />

      <Route path="/quen-mat-khau" element={<ForgotPasswordPage />} />
      <Route path="/dat-lai-mat-khau" element={<ResetPasswordPage />} />

      <Route path="/lam-bai/:id" element={student(<TakeExamPage />)} />
      <Route path="/on-tap/:id/:mode" element={student(<ReviewPracticePage />)} />

      <Route element={<RequireAuth><AppShell /></RequireAuth>}>
        <Route path="/tong-quan" element={<DashboardPage />} />
        <Route path="/tai-khoan" element={<AccountPage />} />
        <Route path="/lop-hoc" element={<ClassesPage />} />
        <Route path="/phuc-khao" element={<AppealsPage />} />
        <Route path="/lop-hoc/:id" element={<ClassDetailPage />} />

        <Route path="/hoc-phan" element={teacher(<CoursesPage />)} />
        <Route path="/hoc-phan/:id" element={teacher(<CourseDetailPage />)} />
        <Route path="/de-thi" element={teacher(<ExamsPage />)} />
        <Route path="/de-thi/moi" element={teacher(<NewExamPage />)} />
        <Route path="/de-thi/:id" element={teacher(<EditExamPage />)} />
        <Route path="/bai-giao" element={teacher(<TeacherAssignmentsPage />)} />
        <Route path="/bai-giao/:id" element={teacher(<AssignmentMonitorPage />)} />
        <Route path="/bai-giao/:id/phan-tich" element={teacher(<AssignmentStatsPage />)} />
        <Route path="/bai-giao/:id/doi-chieu" element={teacher(<IntegrityPage />)} />
        <Route path="/bai-giao/:id/doi-chieu/:first/:second" element={teacher(<CompareAttemptsPage />)} />
        <Route path="/bai-lam/:id" element={teacher(<AttemptReviewPage />)} />

        <Route path="/bai-tap" element={student(<StudentAssignmentsPage />)} />
        <Route path="/bai-tap/:id" element={student(<AssignmentIntroPage />)} />
        <Route path="/ket-qua/:id" element={student(<ResultPage />)} />
        <Route path="/on-tap" element={student(<ReviewSetsPage />)} />
      </Route>
      <Route path="*" element={<NotFoundPage />} />
    </Routes>
    </Suspense>
  );
}
