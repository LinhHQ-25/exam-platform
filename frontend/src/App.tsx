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
import { HOME } from "./workspace";

// Trang nặng chỉ tải khi mở tới. Sinh viên không phải tải phần soạn đề và thống kê của giảng viên.
const AssignmentMonitorPage = lazy(() => import("./pages/AssignmentMonitor"));
const AssignmentStatsPage = lazy(() => import("./pages/AssignmentStats"));
const AttemptReviewPage = lazy(() => import("./pages/AttemptReview"));
const CameraTrialPage = lazy(() => import("./pages/CameraTrial"));
const CompareAttemptsPage = lazy(() => import("./pages/CompareAttempts"));
const CourseDetailPage = lazy(() => import("./pages/CourseDetail"));
const EditExamPage = lazy(() => import("./pages/ExamBuilder").then((page) => ({ default: page.EditExamPage })));
const NewExamPage = lazy(() => import("./pages/ExamBuilder").then((page) => ({ default: page.NewExamPage })));
const IntegrityPage = lazy(() => import("./pages/Integrity"));
const DemoPracticePage = lazy(() => import("./pages/Practice").then((page) => ({ default: page.DemoPracticePage })));
const ReviewPracticePage = lazy(() => import("./pages/Practice").then((page) => ({ default: page.ReviewPracticePage })));
const PoolPracticePage = lazy(() => import("./pages/Practice").then((page) => ({ default: page.PoolPracticePage })));
const PhotoUploadPage = lazy(() => import("./pages/PhotoUpload"));
const PracticeCoursePage = lazy(() => import("./pages/PracticeCourse"));
const JoinRoomPage = lazy(() => import("./pages/JoinRoom"));
const QuickTestPage = lazy(() => import("./pages/QuickTest"));
const QuickTestsPage = lazy(() => import("./pages/QuickTests"));
const TeacherRequestsPage = lazy(() => import("./pages/TeacherRequests"));
const AdminUsersPage = lazy(() => import("./pages/AdminUsers"));
const AdminLogsPage = lazy(() => import("./pages/AdminLogs"));
const PrivacyPage = lazy(() => import("./pages/Legal").then((page) => ({ default: page.PrivacyPage })));
const TermsPage = lazy(() => import("./pages/Legal").then((page) => ({ default: page.TermsPage })));
const TakeExamPage = lazy(() => import("./pages/TakeExam"));

function RequireAuth({ children, roles }: { children: ReactNode; roles?: Role[] }) {
  const { user, loading, offline, retry } = useAuth();
  const location = useLocation();
  if (loading) return <PageLoading />;
  if (offline) return <Offline onRetry={retry} />;
  if (!user) return <Navigate to="/dang-nhap" replace state={{ from: location.pathname + location.search }} />;
  if (roles && !roles.includes(user.role)) return <Navigate to={HOME[user.role]} replace />;
  return children;
}

function Offline({ onRetry }: { onRetry: () => void }) {
  return (
    <main className="not-found">
      <div className="not-found-inner">
        <h1 className="page-title">Chưa kết nối được tới máy chủ</h1>
        <p className="page-intro">Kiểm tra mạng rồi thử lại. Nếu đang làm bài, những câu đã trả lời vẫn còn.</p>
        <button type="button" className="btn btn-primary" onClick={onRetry}>
          Thử lại
        </button>
      </div>
    </main>
  );
}

function GuestOnly({ children }: { children: ReactNode }) {
  const { user, loading } = useAuth();
  const location = useLocation();
  if (loading) return <PageLoading />;
  if (user) {
    const from = (location.state as { from?: string } | null)?.from ?? HOME[user.role];
    return <Navigate to={from} replace />;
  }
  return children;
}

const only = (...roles: Role[]) => (page: ReactNode) => <RequireAuth roles={roles}>{page}</RequireAuth>;
const teacher = only("teacher");
const student = only("student");
const member = only("teacher", "student");
const host = only("teacher", "tutor");
const admin = only("admin");

export default function App() {
  return (
    <Suspense fallback={<PageLoading />}>
    <Routes>
      <Route element={<PublicLayout />}>
        <Route path="/" element={<HomePage />} />
        <Route path="/thi-thu" element={<TryOutPage />} />
        <Route path="/quyen-rieng-tu" element={<PrivacyPage />} />
        <Route path="/dieu-khoan" element={<TermsPage />} />
      </Route>
      <Route path="/thi-thu/:id/:mode" element={<DemoPracticePage />} />
      <Route path="/vao-thi" element={<JoinRoomPage />} />
      <Route path="/vao-thi/:code" element={<JoinRoomPage />} />
      <Route path="/chup-bai" element={<PhotoUploadPage />} />
      <Route path="/chup-bai/:attempt/:question" element={<PhotoUploadPage />} />
      <Route path="/dang-nhap" element={<GuestOnly><LoginPage /></GuestOnly>} />
      <Route path="/dang-ky" element={<GuestOnly><RegisterPage /></GuestOnly>} />

      <Route path="/quen-mat-khau" element={<ForgotPasswordPage />} />
      <Route path="/dat-lai-mat-khau" element={<ResetPasswordPage />} />

      <Route path="/lam-bai/:id" element={student(<TakeExamPage />)} />
      <Route path="/on-tap/hoc-phan/:id/lam" element={student(<PoolPracticePage />)} />
      <Route path="/on-tap/:id/:mode" element={student(<ReviewPracticePage />)} />

      <Route element={<RequireAuth><AppShell /></RequireAuth>}>
        <Route path="/tong-quan" element={member(<DashboardPage />)} />
        <Route path="/tai-khoan" element={<AccountPage />} />
        <Route path="/lop-hoc" element={member(<ClassesPage />)} />
        <Route path="/phuc-khao" element={member(<AppealsPage />)} />
        <Route path="/lop-hoc/:id" element={member(<ClassDetailPage />)} />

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

        <Route path="/thu-giam-sat" element={teacher(<CameraTrialPage />)} />

        <Route path="/kiem-tra-nhanh" element={host(<QuickTestsPage />)} />
        <Route path="/kiem-tra-nhanh/:id" element={host(<QuickTestPage />)} />
        <Route path="/duyet-giang-vien" element={admin(<TeacherRequestsPage />)} />
        <Route path="/quan-tri/tai-khoan" element={admin(<AdminUsersPage />)} />
        <Route path="/quan-tri/nhat-ky" element={admin(<AdminLogsPage />)} />

        <Route path="/bai-tap" element={student(<StudentAssignmentsPage />)} />
        <Route path="/bai-tap/:id" element={student(<AssignmentIntroPage />)} />
        <Route path="/ket-qua/:id" element={student(<ResultPage />)} />
        <Route path="/on-tap" element={student(<ReviewSetsPage />)} />
        <Route path="/on-tap/hoc-phan/:id" element={student(<PracticeCoursePage />)} />
      </Route>
      <Route path="*" element={<NotFoundPage />} />
    </Routes>
    </Suspense>
  );
}
