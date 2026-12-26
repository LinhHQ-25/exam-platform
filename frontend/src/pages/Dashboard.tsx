import { AlertTriangle, BookOpenCheck, CalendarClock, ClipboardCheck, ClipboardList, MessageSquareWarning, NotebookPen, PenLine, Trophy, Users } from "lucide-react";
import type { ReactNode } from "react";
import { Link } from "react-router-dom";

import { useAuth } from "../auth";
import AssignmentList from "../components/AssignmentList";
import { MiniBars, Ring } from "../components/Charts";
import EmptyState from "../components/EmptyState";
import Photo from "../components/Photo";
import PageLoading from "../components/PageLoading";
import { classesApi, termText } from "../classes";
import { assignmentsApi, coursesApi, points, relative, reviewApi, type Assignment } from "../lms";
import { toneOf, toneStyle } from "../tones";
import { useDocumentTitle } from "../useDocumentTitle";
import { useLoad } from "../useLoad";

const WEEKDAYS = ["CN", "T2", "T3", "T4", "T5", "T6", "T7"];

function Kpi({
  icon,
  tone,
  label,
  value,
  sub,
  to,
  visual,
}: {
  icon: ReactNode;
  tone: string;
  label: string;
  value: ReactNode;
  sub: ReactNode;
  to: string;
  visual?: ReactNode;
}) {
  return (
    <Link to={to} className={`kpi kpi-${tone}`}>
      <span className="kpi-icon" aria-hidden="true">
        {icon}
      </span>
      <span className="kpi-body">
        <span className="kpi-label">{label}</span>
        <span className="kpi-value">{value}</span>
        <span className="kpi-sub">{sub}</span>
      </span>
      {visual && <span className="kpi-visual">{visual}</span>}
    </Link>
  );
}

// Bảy ngày tới, mỗi ngày là một cột; bài giao nằm ở ngày đóng (hoặc ngày mở nếu chưa mở).
function WeekBoard({ items, teacher }: { items: Assignment[]; teacher: boolean }) {
  const start = new Date();
  start.setHours(0, 0, 0, 0);
  const days = Array.from({ length: 7 }, (_, index) => {
    const day = new Date(start);
    day.setDate(start.getDate() + index);
    return day;
  });
  const placed = (day: Date) =>
    items.filter((item) => {
      const date = new Date(item.state === "upcoming" ? item.opens_at : item.closes_at);
      return date.toDateString() === day.toDateString();
    });
  return (
    <ol className="week-board">
      {days.map((day, index) => {
        const list = placed(day);
        return (
          <li key={day.toISOString()} className={index === 0 ? "is-today" : ""}>
            <p className="week-day">
              <span>{index === 0 ? "Hôm nay" : WEEKDAYS[day.getDay()]}</span>
              <b>{day.getDate()}</b>
            </p>
            <div className="week-items">
              {list.map((item) => (
                <Link
                  key={item.id}
                  to={teacher ? `/bai-giao/${item.id}` : `/bai-tap/${item.id}`}
                  className={`week-item week-${item.state}`}
                  style={toneStyle(toneOf(item.course_name ?? item.class_name))}
                >
                  <b>{item.title}</b>
                  <span>
                    {item.state === "upcoming" ? "Mở" : "Đóng"}{" "}
                    {new Date(item.state === "upcoming" ? item.opens_at : item.closes_at).toLocaleTimeString("vi-VN", {
                      hour: "2-digit",
                      minute: "2-digit",
                    })}
                    , {item.class_name}
                  </span>
                </Link>
              ))}
            </div>
          </li>
        );
      })}
    </ol>
  );
}

function greeting(): string {
  const hour = new Date().getHours();
  if (hour < 11) return "Chào buổi sáng";
  if (hour < 18) return "Chào buổi chiều";
  return "Chào buổi tối";
}

export default function DashboardPage() {
  useDocumentTitle("Tổng quan");
  const { user } = useAuth();
  const isTeacher = user?.role === "teacher";
  const classes = useLoad(() => classesApi.list());
  const assignments = useLoad(() => assignmentsApi.list());
  const courses = useLoad(() => (isTeacher ? coursesApi.list() : Promise.resolve([])), [isTeacher]);
  const reviews = useLoad(() => (isTeacher ? Promise.resolve([]) : reviewApi.list()), [isTeacher]);
  if (!user) return null;

  const all = assignments.data ?? [];
  const list = classes.data ?? [];
  const open = all.filter((item) => item.state === "open");
  const upcoming = all.filter((item) => item.state === "upcoming").sort((a, b) => a.opens_at.localeCompare(b.opens_at));
  const pending = all.reduce((sum, item) => sum + (item.pending_review ?? 0), 0);
  const todo = open.filter((item) => item.my_status !== "submitted").sort((a, b) => a.closes_at.localeCompare(b.closes_at));
  const submitted = all.filter((item) => item.my_status === "submitted");
  const scored = all.filter((item) => item.my_score !== null);
  const myAverage = scored.length ? scored.reduce((sum, item) => sum + Number(item.my_score), 0) / scored.length : null;
  const students = list.reduce((sum, item) => sum + item.student_count, 0);
  const openDone = open.reduce((sum, item) => sum + (item.submitted_count ?? 0), 0);
  const openTotal = open.reduce((sum, item) => sum + (item.student_count ?? 0), 0);
  const firstPending = all.find((item) => (item.pending_review ?? 0) > 0);
  const featured = isTeacher ? [...open, ...upcoming] : [...todo, ...upcoming];
  const today = new Intl.DateTimeFormat("vi-VN", { weekday: "long", day: "numeric", month: "long" }).format(new Date());
  const loaded = Boolean(assignments.data);

  const attention: { key: string; icon: ReactNode; text: ReactNode; to: string; tone: string }[] = [];
  if (isTeacher) {
    all
      .filter((item) => (item.open_appeals ?? 0) > 0)
      .forEach((item) =>
        attention.push({
          key: `k${item.id}`,
          icon: <MessageSquareWarning className="ic ic-small" />,
          text: (
            <>
              <b>{item.open_appeals} yêu cầu phúc khảo</b> chưa trả lời, {item.title} lớp {item.class_name}
            </>
          ),
          to: `/phuc-khao?bai=${item.id}`,
          tone: "warn",
        }),
      );
    all
      .filter((item) => (item.pending_review ?? 0) > 0)
      .forEach((item) =>
        attention.push({
          key: `p${item.id}`,
          icon: <PenLine className="ic ic-small" />,
          text: (
            <>
              <b>{item.pending_review} câu tự luận</b> chờ duyệt, {item.title} lớp {item.class_name}
            </>
          ),
          to: `/bai-giao/${item.id}`,
          tone: "warn",
        }),
      );
    open.forEach((item) => {
      const left = new Date(item.closes_at).getTime() - Date.now();
      if (left < 24 * 3600 * 1000 && (item.submitted_count ?? 0) < (item.student_count ?? 0))
        attention.push({
          key: `o${item.id}`,
          icon: <AlertTriangle className="ic ic-small" />,
          text: (
            <>
              <b>{(item.student_count ?? 0) - (item.submitted_count ?? 0)} sinh viên</b> lớp {item.class_name} chưa nộp {item.title}, {relative(item.closes_at, "còn")}
            </>
          ),
          to: `/bai-giao/${item.id}`,
          tone: "danger",
        });
    });
    (courses.data ?? [])
      .filter((course) => course.document_count === 0)
      .slice(0, 2)
      .forEach((course) =>
        attention.push({
          key: `d${course.id}`,
          icon: <BookOpenCheck className="ic ic-small" />,
          text: (
            <>
              <b>{course.name}</b> chưa có tài liệu cho AI chấm tự luận
            </>
          ),
          to: `/hoc-phan/${course.id}?tab=tai-lieu`,
          tone: "info",
        }),
      );
  } else {
    todo.forEach((item) =>
      attention.push({
        key: `t${item.id}`,
        icon: <AlertTriangle className="ic ic-small" />,
        text: (
          <>
            <b>{item.title}</b> lớp {item.class_name} đóng {relative(item.closes_at, "sau")}
          </>
        ),
        to: `/bai-tap/${item.id}`,
        tone: new Date(item.closes_at).getTime() - Date.now() < 6 * 3600 * 1000 ? "danger" : "warn",
      }),
    );
  }

  return (
    <div className="dash">
      <header className="dash-head">
        <Photo className="dash-photo" name="san-truong" alt="" sizes="(max-width: 1024px) 100vw, 1100px" eager />
        <div>
          <p className="page-date">{today}</p>
          <h1 className="page-title">
            {greeting()}, {user.full_name}
          </h1>
        </div>
        {isTeacher ? (
          <div className="header-actions">
            <Link className="btn btn-secondary" to="/hoc-phan">
              Ngân hàng câu hỏi
            </Link>
            <Link className="btn btn-primary" to="/de-thi/moi">
              Soạn đề mới
            </Link>
          </div>
        ) : (
          <Link className="btn btn-primary" to={todo[0] ? `/bai-tap/${todo[0].id}` : "/lop-hoc"}>
            {todo[0] ? "Làm bài gần hạn nhất" : "Vào lớp bằng mã"}
          </Link>
        )}
      </header>

      <div className="kpi-row">
        {isTeacher ? (
          <>
            <Kpi
              icon={<ClipboardList className="ic" />}
              tone="green"
              label="Bài đang mở"
              value={loaded ? open.length : "…"}
              sub={openTotal ? `${openDone}/${openTotal} lượt đã nộp` : "Chưa có bài nào mở"}
              to="/bai-giao"
              visual={<Ring value={openDone} total={openTotal} color="var(--accent)" />}
            />
            <Kpi
              icon={<CalendarClock className="ic" />}
              tone="blue"
              label="Bài sắp mở"
              value={loaded ? upcoming.length : "…"}
              sub={upcoming[0] ? `Gần nhất ${relative(upcoming[0].opens_at, "sau")}` : "Không có lịch mới"}
              to="/bai-giao"
            />
            <Kpi
              icon={<PenLine className="ic" />}
              tone="amber"
              label="Tự luận chờ duyệt"
              value={loaded ? pending : "…"}
              sub={pending ? "Bấm để duyệt điểm" : "Đã duyệt hết"}
              to={firstPending ? `/bai-giao/${firstPending.id}` : "/bai-giao"}
            />
            <Kpi
              icon={<Users className="ic" />}
              tone="red"
              label="Sinh viên"
              value={classes.data ? students : "…"}
              sub={`Trong ${list.length} lớp học phần`}
              to="/lop-hoc"
              visual={list.length > 2 ? <MiniBars values={list.slice(0, 6).map((item) => item.student_count)} /> : undefined}
            />
          </>
        ) : (
          <>
            <Kpi
              icon={<ClipboardList className="ic" />}
              tone="green"
              label="Bài cần làm"
              value={loaded ? todo.length : "…"}
              sub={todo[0] ? `Gần nhất đóng ${relative(todo[0].closes_at, "sau")}` : "Không có bài đang chờ"}
              to="/bai-tap"
            />
            <Kpi
              icon={<CalendarClock className="ic" />}
              tone="blue"
              label="Bài sắp mở"
              value={loaded ? upcoming.length : "…"}
              sub={upcoming[0] ? `Gần nhất ${relative(upcoming[0].opens_at, "sau")}` : "Không có lịch mới"}
              to="/bai-tap"
            />
            <Kpi
              icon={<ClipboardCheck className="ic" />}
              tone="amber"
              label="Bài đã nộp"
              value={loaded ? submitted.length : "…"}
              sub={`${scored.length} bài đã có điểm`}
              to="/bai-tap"
              visual={<Ring value={submitted.length} total={Math.max(all.length, 1)} />}
            />
            <Kpi
              icon={<Trophy className="ic" />}
              tone="red"
              label="Điểm trung bình"
              value={myAverage !== null ? points(Math.round(myAverage * 100) / 100) : "–"}
              sub="Thang 10, các bài đã công bố"
              to="/bai-tap"
              visual={scored.length > 2 ? <MiniBars values={scored.slice(0, 6).reverse().map((item) => Number(item.my_score))} /> : undefined}
            />
          </>
        )}
      </div>

      <div className="dash-grid">
        <div className="dash-main">
        <section className="panel dash-week" aria-labelledby="lich">
          <div className="panel-head">
            <h2 id="lich" className="panel-title">
              <CalendarClock className="ic" aria-hidden="true" /> 7 ngày tới
            </h2>
            <span className="panel-note">Bài đang mở xếp theo ngày đóng, bài sắp mở xếp theo ngày mở</span>
          </div>
          {assignments.loading && !assignments.data ? <PageLoading inline /> : <WeekBoard items={all.filter((item) => item.state !== "closed")} teacher={isTeacher} />}
        </section>

        <section className="panel dash-assign" aria-labelledby="bai">
          <div className="panel-head">
            <h2 id="bai" className="panel-title">
              <ClipboardList className="ic" aria-hidden="true" /> {isTeacher ? "Bài đang và sắp mở" : "Bài cần làm và sắp mở"}
            </h2>
            <Link to={isTeacher ? "/bai-giao" : "/bai-tap"} className="text-link">
              Xem tất cả
            </Link>
          </div>
          {assignments.loading && !assignments.data ? (
            <PageLoading inline />
          ) : featured.length ? (
            <AssignmentList items={featured.slice(0, 6)} teacher={isTeacher} />
          ) : (
            <EmptyState title={isTeacher ? "Không có bài nào đang mở" : "Không có bài nào cần làm"}>
              {isTeacher ? (
                <>
                  Mở một đề trong mục <Link to="/de-thi">Đề thi</Link> rồi bấm Giao cho lớp.
                </>
              ) : (
                "Bài được giao hiển thị tại đây, sắp xếp theo thời hạn."
              )}
            </EmptyState>
          )}
        </section>

        </div>

        <div className="dash-side">
        <section className="panel dash-attention" aria-labelledby="chu-y">
          <div className="panel-head">
            <h2 id="chu-y" className="panel-title">
              <AlertTriangle className="ic" aria-hidden="true" /> Cần chú ý
            </h2>
            <span className="panel-count">{attention.length}</span>
          </div>
          {attention.length ? (
            <ul className="attention-list">
              {attention.slice(0, 6).map((item) => (
                <li key={item.key}>
                  <Link to={item.to} className={`attention attention-${item.tone}`}>
                    <span className="attention-icon" aria-hidden="true">
                      {item.icon}
                    </span>
                    <span>{item.text}</span>
                  </Link>
                </li>
              ))}
            </ul>
          ) : (
            <p className="panel-empty">Không có mục cần xử lý.</p>
          )}
        </section>

          <section className="panel" aria-labelledby="lop">
            <div className="panel-head">
              <h2 id="lop" className="panel-title">
                <Users className="ic" aria-hidden="true" /> Lớp học phần
              </h2>
              <Link to="/lop-hoc" className="text-link">
                {isTeacher ? "Quản lý" : "Vào lớp mới"}
              </Link>
            </div>
            {list.length ? (
              <ul className="class-mini">
                {list.slice(0, 5).map((item) => {
                  const tone = toneOf(item.course_name ?? item.name);
                  return (
                    <li key={item.id}>
                      <Link to={`/lop-hoc/${item.id}`} style={toneStyle(tone)}>
                        <span className="class-mini-badge">{item.name.slice(-3)}</span>
                        <span className="class-mini-text">
                          <b>{item.name}</b>
                          <small>
                            {item.course_name ?? "Chưa gắn học phần"}, {termText(item).toLowerCase()}
                          </small>
                        </span>
                        <span className="class-mini-count">{item.student_count} SV</span>
                      </Link>
                    </li>
                  );
                })}
              </ul>
            ) : (
              <p className="panel-empty">
                {isTeacher ? "Chưa có lớp nào." : "Bạn chưa tham gia lớp nào."}{" "}
                <Link to={isTeacher ? "/lop-hoc?tao=1" : "/lop-hoc"}>{isTeacher ? "Tạo lớp" : "Nhập mã lớp"}</Link>
              </p>
            )}
          </section>

          {isTeacher ? (
            <section className="panel" aria-labelledby="hoc-phan">
              <div className="panel-head">
                <h2 id="hoc-phan" className="panel-title">
                  <BookOpenCheck className="ic" aria-hidden="true" /> Ngân hàng câu hỏi
                </h2>
                <Link to="/hoc-phan" className="text-link">
                  Tất cả
                </Link>
              </div>
              {courses.data && courses.data.length ? (
                <ul className="bank-bars">
                  {courses.data.slice(0, 5).map((course) => {
                    const max = Math.max(1, ...courses.data!.map((item) => item.question_count));
                    return (
                      <li key={course.id}>
                        <Link to={`/hoc-phan/${course.id}`}>
                          <span className="bank-bars-name">{course.name}</span>
                          <span className="bank-bars-track">
                            <span style={{ width: `${(course.question_count / max) * 100}%` }} />
                          </span>
                          <span className="bank-bars-value">{course.question_count}</span>
                        </Link>
                      </li>
                    );
                  })}
                </ul>
              ) : (
                <p className="panel-empty">
                  <Link to="/hoc-phan?tao=1">Tạo học phần</Link> để bắt đầu soạn ngân hàng câu hỏi.
                </p>
              )}
            </section>
          ) : (
            <section className="panel" aria-labelledby="on-tap">
              <div className="panel-head">
                <h2 id="on-tap" className="panel-title">
                  <NotebookPen className="ic" aria-hidden="true" /> Ôn tập
                </h2>
                <Link to="/on-tap" className="text-link">
                  Tất cả
                </Link>
              </div>
              {reviews.data && reviews.data.length ? (
                <ul className="class-mini">
                  {reviews.data.slice(0, 5).map((set) => (
                    <li key={set.assignment_id}>
                      <Link to={`/on-tap/${set.assignment_id}/on-tap`} style={toneStyle(toneOf(set.course_name ?? set.class_name))}>
                        <span className="class-mini-badge">{set.question_count}</span>
                        <span className="class-mini-text">
                          <b>{set.title}</b>
                          <small>{set.course_name ?? set.class_name}</small>
                        </span>
                      </Link>
                    </li>
                  ))}
                </ul>
              ) : (
                <p className="panel-empty">Đề được giảng viên mở để ôn tập sẽ hiển thị tại đây sau khi bài đóng.</p>
              )}
            </section>
          )}
        </div>
      </div>
    </div>
  );
}
