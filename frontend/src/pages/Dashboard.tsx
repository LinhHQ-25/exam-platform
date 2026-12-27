import { Clock, MessageSquareWarning, PenLine, type LucideIcon } from "lucide-react";
import type { ReactNode } from "react";
import { Link } from "react-router-dom";

import { useAuth } from "../auth";
import AssignmentList, { groupByExam } from "../components/AssignmentList";
import EmptyState from "../components/EmptyState";
import PageLoading from "../components/PageLoading";
import { InlineProblem } from "../components/PageProblem";
import Photo from "../components/Photo";
import { StepList } from "../components/StepList";
import { classesApi } from "../classes";
import { assignmentsApi, coursesApi, points, relative, shortDateTime, type Assignment } from "../lms";
import { useDocumentTitle } from "../useDocumentTitle";
import { useLoad } from "../useLoad";

const DAY = 24 * 3600 * 1000;

function greeting(): string {
  const hour = new Date().getHours();
  if (hour < 11) return "Chào buổi sáng";
  if (hour < 18) return "Chào buổi chiều";
  return "Chào buổi tối";
}

function Section({ title, more, children }: { title: string; more?: string; children: ReactNode }) {
  return (
    <section className="home-section">
      <div className="home-section-head">
        <h2>{title}</h2>
        {more && <Link to={more}>Xem tất cả</Link>}
      </div>
      {children}
    </section>
  );
}

interface Task {
  key: string;
  icon: LucideIcon;
  count: number;
  label: string;
  note: string;
  to: string;
}

/** Những việc đang chờ giảng viên. Cùng một đề ở nhiều lớp chỉ tính là một việc. */
function teacherTasks(all: Assignment[]): Task[] {
  const tasks: Task[] = [];
  const appeals = all.filter((item) => (item.open_appeals ?? 0) > 0);
  if (appeals.length)
    tasks.push({
      key: "phuc-khao",
      icon: MessageSquareWarning,
      count: appeals.reduce((sum, item) => sum + (item.open_appeals ?? 0), 0),
      label: "yêu cầu phúc khảo chưa trả lời",
      note: appeals.length > 1 ? `${appeals[0].title} và ${appeals.length - 1} bài khác` : `${appeals[0].title}, lớp ${appeals[0].class_name}`,
      to: appeals.length > 1 ? "/phuc-khao" : `/phuc-khao?bai=${appeals[0].id}`,
    });
  for (const { key, title, items } of groupByExam(all.filter((item) => (item.pending_review ?? 0) > 0)))
    tasks.push({
      key,
      icon: PenLine,
      count: items.reduce((sum, item) => sum + (item.pending_review ?? 0), 0),
      label: "câu tự luận chờ duyệt",
      note: `${title}, ${items.length > 1 ? `${items[0].course_name ?? ""} ${items.length} lớp`.trim() : `lớp ${items[0].class_name}`}`,
      to: items.length > 1 ? "/bai-giao?muc=cho-duyet" : `/bai-giao/${items[0].id}`,
    });
  for (const item of all) {
    const missing = (item.student_count ?? 0) - (item.submitted_count ?? 0);
    if (item.state === "open" && missing > 0 && new Date(item.closes_at).getTime() - Date.now() < DAY)
      tasks.push({ key: `han-${item.id}`, icon: Clock, count: missing, label: "sinh viên chưa nộp", note: `${item.title}, lớp ${item.class_name}, ${relative(item.closes_at, "còn")}`, to: `/bai-giao/${item.id}` });
  }
  return tasks;
}

function TeacherHome({ all }: { all: Assignment[] }) {
  const courses = useLoad(() => coursesApi.list());
  const classes = useLoad(() => classesApi.list());
  const tasks = teacherTasks(all);
  const open = all.filter((item) => item.state === "open").sort((a, b) => a.closes_at.localeCompare(b.closes_at));
  const upcoming = all.filter((item) => item.state === "upcoming").sort((a, b) => a.opens_at.localeCompare(b.opens_at));

  if (!all.length) {
    if (!courses.data || !classes.data) return <PageLoading inline />;
    const has = (key: "question_count" | "exam_count") => courses.data!.some((course) => course[key] > 0);
    return (
      <StepList
        title="Bắt đầu với bốn bước"
        steps={[
          { label: "Tạo học phần và thêm câu hỏi", done: has("question_count"), to: "/hoc-phan" },
          { label: "Soạn một đề thi", done: has("exam_count"), to: "/de-thi/moi" },
          { label: "Tạo lớp, gửi mã lớp cho sinh viên", done: classes.data.length > 0, to: "/lop-hoc" },
          { label: "Giao đề cho lớp", done: false, to: "/de-thi" },
        ]}
      />
    );
  }

  return (
    <>
      {tasks.length > 0 && (
        <Section title="Việc cần làm">
          <ul className="task-cards">
            {tasks.slice(0, 3).map((task) => (
              <li key={task.key}>
                <Link to={task.to}>
                  <task.icon className="ic" aria-hidden="true" />
                  <strong>{task.count}</strong>
                  <b>{task.label}</b>
                  <span>{task.note}</span>
                </Link>
              </li>
            ))}
          </ul>
        </Section>
      )}
      <Section title="Đang mở" more="/bai-giao">
        {open.length ? <AssignmentList items={open} teacher /> : <EmptyState title="Không có bài nào đang mở">Mở một đề trong mục Đề thi rồi bấm Giao cho lớp.</EmptyState>}
      </Section>
      {upcoming.length > 0 && (
        <Section title="Sắp mở" more="/bai-giao?muc=sap-mo">
          <AssignmentList items={upcoming} teacher />
        </Section>
      )}
    </>
  );
}

function StudentHome({ all }: { all: Assignment[] }) {
  const todo = all.filter((item) => item.state === "open" && item.my_status !== "submitted").sort((a, b) => a.closes_at.localeCompare(b.closes_at));
  const upcoming = all.filter((item) => item.state === "upcoming").sort((a, b) => a.opens_at.localeCompare(b.opens_at));
  const scored = all.filter((item) => item.my_score !== null).sort((a, b) => b.closes_at.localeCompare(a.closes_at));
  const [next, ...rest] = todo;

  return (
    <>
      {next ? (
        <Section title="Cần làm trước">
          <Link to={`/bai-tap/${next.id}`} className="next-work">
            <span className="next-work-text">
              <b>{next.title}</b>
              <span>
                {next.course_name ?? `Lớp ${next.class_name}`}, {next.duration_minutes} phút, {next.question_count} câu
              </span>
            </span>
            <span className="next-work-time">
              <b>{relative(next.closes_at, "Còn")}</b>
              <span>Đóng lúc {shortDateTime(next.closes_at)}</span>
            </span>
            <span className="btn btn-primary">{next.my_status === "in_progress" ? "Làm tiếp" : "Làm bài"}</span>
          </Link>
        </Section>
      ) : (
        <EmptyState title="Không có bài nào cần làm">
          {all.length ? "Bài mới được giao sẽ hiện ở đây." : (
            <>
              Vào lớp bằng mã giảng viên gửi để nhận bài. <Link to="/lop-hoc">Nhập mã lớp</Link>
            </>
          )}
        </EmptyState>
      )}
      {rest.length > 0 && (
        <Section title="Các bài khác đang mở" more="/bai-tap">
          <AssignmentList items={rest.slice(0, 3)} teacher={false} />
        </Section>
      )}
      {upcoming.length > 0 && (
        <Section title="Sắp mở" more="/bai-tap?muc=sap-mo">
          <AssignmentList items={upcoming.slice(0, 3)} teacher={false} />
        </Section>
      )}
      {scored.length > 0 && (
        <Section title="Điểm gần đây" more="/bai-tap?muc=da-xong">
          <ul className="score-cards">
            {scored.slice(0, 3).map((item) => (
              <li key={item.id}>
                <Link to={item.my_attempt_id ? `/ket-qua/${item.my_attempt_id}` : `/bai-tap/${item.id}`}>
                  <strong>{points(item.my_score!)}</strong>
                  <b>{item.title}</b>
                  <span>{item.course_name ?? item.class_name}</span>
                </Link>
              </li>
            ))}
          </ul>
        </Section>
      )}
    </>
  );
}

export default function DashboardPage() {
  useDocumentTitle("Tổng quan");
  const { user } = useAuth();
  const { data, error, reload } = useLoad(() => assignmentsApi.list());
  if (!user) return null;
  const isTeacher = user.role === "teacher";
  const today = new Intl.DateTimeFormat("vi-VN", { weekday: "long", day: "numeric", month: "long" }).format(new Date());

  return (
    <div className="page page-wide work-home">
      <header className="dash-head">
        <Photo className="dash-photo" name="san-truong" alt="" sizes="(max-width: 1024px) 100vw, 1100px" eager />
        <div>
          <p className="page-date">{today}</p>
          <h1 className="page-title">
            {greeting()}, {user.full_name}
          </h1>
        </div>
        {isTeacher ? (
          <Link className="btn btn-primary" to="/de-thi/moi">
            Soạn đề mới
          </Link>
        ) : (
          <Link className="btn btn-secondary" to="/lop-hoc">
            Vào lớp bằng mã
          </Link>
        )}
      </header>
      {error && !data ? <InlineProblem error={error} onRetry={() => void reload()} /> : !data ? <PageLoading inline /> : isTeacher ? <TeacherHome all={data} /> : <StudentHome all={data} />}
    </div>
  );
}
