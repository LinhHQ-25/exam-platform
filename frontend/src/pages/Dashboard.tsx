import { CalendarDays, ClipboardList, LibraryBig, Plus, Users } from "lucide-react";
import { Link } from "react-router-dom";

import { givenName } from "../api";
import { useAuth } from "../auth";
import ElementTile from "../components/ElementTile";
import EmptyState from "../components/EmptyState";
import PageLoading from "../components/PageLoading";
import SetRow from "../components/SetRow";
import { classesApi, type ClassSummary } from "../classes";
import { sortedByDate, subjectOf } from "../data/library";
import { useDocumentTitle } from "../useDocumentTitle";
import { useLoad } from "../useLoad";

const WEEKDAYS = ["T2", "T3", "T4", "T5", "T6", "T7", "CN"];

function WeekStrip() {
  const today = new Date();
  const monday = new Date(today);
  monday.setDate(today.getDate() - ((today.getDay() + 6) % 7));
  return (
    <ol className="week" aria-label="Các ngày trong tuần">
      {WEEKDAYS.map((label, index) => {
        const day = new Date(monday);
        day.setDate(monday.getDate() + index);
        const isToday = day.toDateString() === today.toDateString();
        return (
          <li key={label} className={isToday ? "is-today" : ""} aria-current={isToday ? "date" : undefined}>
            <span>{label}</span>
            <b>{day.getDate()}</b>
          </li>
        );
      })}
    </ol>
  );
}

function MiniSheet() {
  const marks = [1, 3, 0, 2, 1];
  return (
    <div className="hello-sheet" aria-hidden="true">
      {marks.map((mark, row) => (
        <span key={row}>
          {[0, 1, 2, 3].map((choice) => (
            <i key={choice} className={choice === mark ? "is-filled" : ""} />
          ))}
        </span>
      ))}
    </div>
  );
}

function ClassBars({ classes }: { classes: ClassSummary[] }) {
  const total = classes.reduce((sum, item) => sum + item.student_count, 0);
  const max = Math.max(1, ...classes.map((item) => item.student_count));
  return (
    <div className="bars">
      <p className="bars-total">
        <b>{total}</b> học sinh trong {classes.length} lớp
      </p>
      <ul>
        {classes.slice(0, 4).map((item) => {
          const subject = subjectOf(item.subject_id);
          return (
            <li key={item.id}>
              <Link to={`/lop-hoc/${item.id}`}>{item.name}</Link>
              <span className="bar-track">
                <span style={{ width: `${(item.student_count / max) * 100}%`, background: subject.color }} />
              </span>
              <span className="bar-value">{item.student_count}</span>
            </li>
          );
        })}
      </ul>
    </div>
  );
}

export default function DashboardPage() {
  useDocumentTitle("Tổng quan");
  const { user } = useAuth();
  const classes = useLoad(() => classesApi.list());
  if (!user) return null;
  const isTeacher = user.role === "teacher";
  const list = classes.data ?? [];
  const students = list.reduce((sum, item) => sum + item.student_count, 0);
  const today = new Intl.DateTimeFormat("vi-VN", { weekday: "long", day: "numeric", month: "long" }).format(new Date());
  const suggestion = sortedByDate()[0];
  const suggestionSubject = subjectOf(suggestion.subjectId);

  let summary = "";
  if (classes.data) {
    if (isTeacher) {
      summary = list.length
        ? `Bạn đang dạy ${list.length} lớp với ${students} học sinh.`
        : "Tạo lớp đầu tiên rồi gửi mã lớp cho học sinh để bắt đầu.";
    } else {
      summary = list.length
        ? `Bạn đang học ${list.length} lớp. Bài được giao sẽ hiện ở đây.`
        : "Nhập mã lớp giáo viên gửi để vào lớp đầu tiên.";
    }
  }

  return (
    <div className="dash">
      <div className="bento">
        <section className="tile tile-hello" aria-labelledby="chao">
          <MiniSheet />
          <p className="hello-date">{today}</p>
          <h1 id="chao" className="hello-title">
            Chào {givenName(user.full_name)}
          </h1>
          <p className="hello-text">{summary || "Đang tải lớp học của bạn…"}</p>
          <div className="hello-actions">
            {isTeacher ? (
              <Link className="btn btn-on-dark" to="/lop-hoc?tao=1">
                <Plus className="ic" aria-hidden="true" />
                Tạo lớp
              </Link>
            ) : (
              <Link className="btn btn-on-dark" to="/lop-hoc">
                <Plus className="ic" aria-hidden="true" />
                Vào lớp bằng mã
              </Link>
            )}
            {list[0] ? (
              <Link className="btn btn-ghost-dark" to={`/lop-hoc/${list[0].id}`}>
                <Users className="ic" aria-hidden="true" />
                Mở lớp {list[0].name}
              </Link>
            ) : (
              <Link className="btn btn-ghost-dark" to="/thu-vien">
                <LibraryBig className="ic" aria-hidden="true" />
                Mở thư viện
              </Link>
            )}
          </div>
        </section>

        <section className="tile" aria-labelledby="tuan-nay">
          <h2 id="tuan-nay" className="tile-title">
            <CalendarDays className="ic" aria-hidden="true" />
            Tuần này
          </h2>
          <WeekStrip />
          <p className="tile-note">Chưa có bài kiểm tra nào trong tuần. Lịch sẽ hiện khi có bài được giao.</p>
        </section>

        {isTeacher ? (
          <section className="tile" aria-labelledby="si-so">
            <h2 id="si-so" className="tile-title">
              <Users className="ic" aria-hidden="true" />
              Sĩ số các lớp
            </h2>
            {classes.loading && !classes.data ? (
              <PageLoading inline />
            ) : list.length ? (
              <ClassBars classes={list} />
            ) : (
              <p className="tile-note">Tạo lớp để thấy sĩ số từng lớp ở đây.</p>
            )}
          </section>
        ) : (
          <section className="tile" aria-labelledby="goi-y">
            <h2 id="goi-y" className="tile-title">
              <LibraryBig className="ic" aria-hidden="true" />
              Gợi ý ôn tập
            </h2>
            <div className="suggest">
              <ElementTile subject={suggestionSubject} size="md" />
              <div>
                <Link to={`/de/${suggestion.id}`} className="suggest-title">
                  {suggestion.title}
                </Link>
                <p>
                  {suggestionSubject.name} {suggestion.grade}, {suggestion.questions.length} câu, {suggestion.minutes} phút
                </p>
              </div>
            </div>
            <Link className="btn btn-secondary btn-small" to={`/de/${suggestion.id}/on-tap`}>
              Ôn tập ngay
            </Link>
          </section>
        )}

        <section className="tile tile-wide" aria-labelledby="bai">
          <h2 id="bai" className="tile-title">
            <ClipboardList className="ic" aria-hidden="true" />
            {isTeacher ? "Bài đã giao" : "Bài cần làm"}
          </h2>
          <EmptyState title={isTeacher ? "Chưa giao bài nào" : "Chưa có bài nào được giao"}>
            {isTeacher
              ? "Mục Giao bài đang được xây dựng. Bài bạn giao sẽ hiện ở đây kèm số học sinh đã nộp."
              : "Bài kiểm tra và bài tập của các lớp bạn tham gia sẽ hiện ở đây, sắp theo hạn nộp."}
          </EmptyState>
        </section>

        <section className="tile" aria-labelledby="lop">
          <h2 id="lop" className="tile-title">
            <Users className="ic" aria-hidden="true" />
            {isTeacher ? "Lớp đang dạy" : "Lớp của tôi"}
            {list.length > 0 && (
              <Link to="/lop-hoc" className="tile-link">
                Tất cả
              </Link>
            )}
          </h2>
          {classes.loading && !classes.data ? (
            <PageLoading inline />
          ) : classes.error ? (
            <p className="tile-note">
              {classes.error.message}{" "}
              <button type="button" className="text-button" onClick={() => void classes.reload()}>
                Thử lại
              </button>
            </p>
          ) : list.length ? (
            <ul className="mini-classes">
              {list.slice(0, 4).map((item) => {
                const subject = subjectOf(item.subject_id);
                return (
                  <li key={item.id}>
                    <Link to={`/lop-hoc/${item.id}`} style={{ background: subject.color }} className="mini-cover">
                      <span>{item.name}</span>
                    </Link>
                    <span className="mini-class-meta">
                      {subject.name}, {item.student_count} HS
                    </span>
                  </li>
                );
              })}
            </ul>
          ) : (
            <p className="tile-note">
              {isTeacher ? "Chưa có lớp nào." : "Bạn chưa tham gia lớp nào."}{" "}
              <Link to={isTeacher ? "/lop-hoc?tao=1" : "/lop-hoc"}>{isTeacher ? "Tạo lớp" : "Nhập mã lớp"}</Link>
            </p>
          )}
        </section>
      </div>

      <section className="dash-section" aria-labelledby="thu-vien">
        <div className="home-section-head">
          <h2 id="thu-vien" className="tile-title">
            <LibraryBig className="ic" aria-hidden="true" />
            {isTeacher ? "Đề mới trong thư viện" : "Ôn tập trong thư viện"}
          </h2>
          <Link to="/thu-vien" className="text-link">
            Mở thư viện đề
          </Link>
        </div>
        <div className="set-list">
          {sortedByDate()
            .slice(0, 3)
            .map((set) => (
              <SetRow key={set.id} set={set} />
            ))}
        </div>
      </section>
    </div>
  );
}
