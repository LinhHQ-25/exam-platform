import { useState, type FormEvent } from "react";
import { Link, useNavigate } from "react-router-dom";

import ElementTile from "../components/ElementTile";
import SetRow from "../components/SetRow";
import {
  countBy,
  GRADES,
  KINDS,
  SETS,
  setProvince,
  sortedByDate,
  SUBJECTS,
  subjectOf,
  TEACHERS,
} from "../data/library";
import { useDocumentTitle } from "../useDocumentTitle";

const POPULAR = ["Cực trị", "Dao động điều hoà", "Câu điều kiện", "Bảng tuần hoàn", "Python"];

function WorkspacePreview({ view }: { view: "teacher" | "student" }) {
  if (view === "teacher") {
    return (
      <div className="mock" aria-hidden="true">
        <div className="mock-bar">
          <span />
          <span />
          <span />
          <em>Lớp 12A3, Toán</em>
        </div>
        <div className="mock-body">
          <div className="mock-head">
            <strong>Bài đã giao</strong>
            <span className="mock-button">Giao bài mới</span>
          </div>
          {[
            { title: "Kiểm tra 15 phút: Cực trị", due: "Hạn 27/12", done: 32, total: 40 },
            { title: "Ôn tập chương I", due: "Hạn 22/12", done: 40, total: 40 },
            { title: "Bài tập: Tiệm cận", due: "Hạn 30/12", done: 11, total: 40 },
          ].map((row) => (
            <div className="mock-row" key={row.title}>
              <div>
                <span className="mock-title">{row.title}</span>
                <span className="mock-sub">{row.due}</span>
              </div>
              <div className="mock-progress">
                <span style={{ width: `${(row.done / row.total) * 100}%` }} />
              </div>
              <span className="mock-count">
                {row.done}/{row.total} đã nộp
              </span>
            </div>
          ))}
        </div>
      </div>
    );
  }
  return (
    <div className="mock" aria-hidden="true">
      <div className="mock-bar">
        <span />
        <span />
        <span />
        <em>Bài cần làm</em>
      </div>
      <div className="mock-body">
        {[
          { title: "Kiểm tra 15 phút: Cực trị", sub: "Toán, cô Minh Anh", status: "Còn 2 ngày", tone: "warn" },
          { title: "Unit 4: Câu bị động", sub: "Tiếng Anh, cô Thu Hà", status: "Còn 5 ngày", tone: "info" },
          { title: "Ôn tập chương I", sub: "Toán, cô Minh Anh", status: "8,5 điểm", tone: "done" },
        ].map((row) => (
          <div className="mock-row" key={row.title}>
            <div>
              <span className="mock-title">{row.title}</span>
              <span className="mock-sub">{row.sub}</span>
            </div>
            <span className={`mock-status mock-status-${row.tone}`}>{row.status}</span>
          </div>
        ))}
      </div>
    </div>
  );
}

export default function HomePage() {
  useDocumentTitle("Thư viện đề ôn tập và lớp học trực tuyến");
  const navigate = useNavigate();
  const [finder, setFinder] = useState({ lop: "", mon: "", q: "" });
  const [grade, setGrade] = useState<number | null>(null);
  const [view, setView] = useState<"teacher" | "student">("teacher");

  const latest = sortedByDate().slice(0, 5);
  const gradeSets = grade ? SETS.filter((set) => set.grade === grade) : SETS;
  const subjectCounts = countBy(gradeSets, (set) => set.subjectId);
  const kindCounts = countBy(SETS, (set) => set.kind);
  const provinceCounts = [...countBy(SETS, setProvince)].sort((a, b) => b[1] - a[1]);
  const teacherCounts = countBy(SETS, (set) => set.teacherId);
  const topTeachers = [...TEACHERS].sort((a, b) => (teacherCounts.get(b.id) ?? 0) - (teacherCounts.get(a.id) ?? 0)).slice(0, 4);

  function handleFind(event: FormEvent) {
    event.preventDefault();
    const params = new URLSearchParams();
    if (finder.lop) params.set("lop", finder.lop);
    if (finder.mon) params.set("mon", finder.mon);
    if (finder.q.trim()) params.set("q", finder.q.trim());
    navigate(`/thu-vien${params.size ? `?${params}` : ""}`);
  }

  return (
    <main className="home">
      <section className="home-band">
        <div className="container home-band-inner">
          <div className="home-finder">
            <h1 className="home-title">Đề ôn tập do giáo viên chia sẻ, xếp theo lớp, môn và trường</h1>
            <p className="home-lead">Chọn lớp và môn bạn đang học, hoặc tìm đúng tên chương thầy cô vừa dạy.</p>
            <form className="finder" onSubmit={handleFind}>
              <label className="finder-field">
                <span>Lớp</span>
                <select value={finder.lop} onChange={(event) => setFinder({ ...finder, lop: event.target.value })}>
                  <option value="">Tất cả lớp</option>
                  {GRADES.map((value) => (
                    <option key={value} value={value}>
                      Lớp {value}
                    </option>
                  ))}
                </select>
              </label>
              <label className="finder-field">
                <span>Môn</span>
                <select value={finder.mon} onChange={(event) => setFinder({ ...finder, mon: event.target.value })}>
                  <option value="">Tất cả môn</option>
                  {SUBJECTS.map((subject) => (
                    <option key={subject.id} value={subject.id}>
                      {subject.name}
                    </option>
                  ))}
                </select>
              </label>
              <label className="finder-field finder-keyword">
                <span>Từ khoá</span>
                <input
                  type="search"
                  value={finder.q}
                  onChange={(event) => setFinder({ ...finder, q: event.target.value })}
                  placeholder="Ví dụ: tiệm cận, câu bị động"
                />
              </label>
              <button type="submit" className="btn btn-primary finder-submit">
                Tìm đề
              </button>
            </form>
            <div className="popular">
              <span>Hay được tìm:</span>
              {POPULAR.map((term) => (
                <Link key={term} to={`/thu-vien?q=${encodeURIComponent(term)}`} className="chip">
                  {term}
                </Link>
              ))}
            </div>
          </div>

          <aside className="teacher-callout">
            <p className="teacher-callout-kicker">Dành cho thầy cô</p>
            <h2>Mở lớp, giao bài và chấm trắc nghiệm ngay trên web</h2>
            <ul>
              <li>Tạo lớp, gửi mã để học sinh vào lớp</li>
              <li>Soạn đề từ ngân hàng câu hỏi theo chương, độ khó</li>
              <li>Giao bài có hạn nộp, xem ai đã nộp</li>
              <li>Công khai đề để học sinh nơi khác cùng ôn</li>
            </ul>
            <Link className="btn btn-sticky" to="/dang-ky?vai-tro=giao-vien">
              Đăng ký tài khoản giáo viên
            </Link>
          </aside>
        </div>
      </section>

      <section className="container home-section" aria-labelledby="theo-mon">
        <div className="home-section-head">
          <h2 id="theo-mon" className="block-title">
            Ôn theo môn
          </h2>
          <div className="grade-tabs" role="group" aria-label="Chọn lớp">
            <button type="button" aria-pressed={grade === null} onClick={() => setGrade(null)}>
              Tất cả
            </button>
            {GRADES.map((value) => (
              <button key={value} type="button" aria-pressed={grade === value} onClick={() => setGrade(value)}>
                Lớp {value}
              </button>
            ))}
          </div>
        </div>
        <div className="element-grid">
          {SUBJECTS.map((subject) => {
            const count = subjectCounts.get(subject.id) ?? 0;
            const to = `/thu-vien?mon=${subject.id}${grade ? `&lop=${grade}` : ""}`;
            return count > 0 ? (
              <Link key={subject.id} to={to} className="element-link">
                <ElementTile subject={subject} count={count} size="lg" />
                <span className="sr-only">
                  {subject.name}, {count} đề
                </span>
                <span className="element-caption">{count} đề</span>
              </Link>
            ) : (
              <div key={subject.id} className="element-link is-empty">
                <ElementTile subject={subject} count={0} size="lg" />
                <span className="sr-only">{subject.name}, chưa có đề</span>
                <span className="element-caption">Chưa có đề</span>
              </div>
            );
          })}
        </div>
      </section>

      <section className="container home-columns">
        <div aria-labelledby="de-moi">
          <div className="home-section-head">
            <h2 id="de-moi" className="block-title">
              Đề mới chia sẻ
            </h2>
            <Link to="/thu-vien" className="text-link">
              Xem tất cả {SETS.length} đề
            </Link>
          </div>
          <div className="set-list">
            {latest.map((set) => (
              <SetRow key={set.id} set={set} />
            ))}
          </div>
        </div>

        <aside className="home-aside">
          <section className="side-box">
            <h2>Theo kỳ kiểm tra</h2>
            <ul className="side-list">
              {KINDS.map((kind) => (
                <li key={kind}>
                  <Link to={`/thu-vien?loai=${encodeURIComponent(kind)}`}>{kind}</Link>
                  <span>{kindCounts.get(kind) ?? 0}</span>
                </li>
              ))}
            </ul>
          </section>
          <section className="side-box">
            <h2>Theo tỉnh, thành phố</h2>
            <ul className="side-list">
              {provinceCounts.map(([province, count]) => (
                <li key={province}>
                  <Link to={`/thu-vien?tinh=${encodeURIComponent(province)}`}>{province}</Link>
                  <span>{count}</span>
                </li>
              ))}
            </ul>
          </section>
          <section className="side-box">
            <h2>Giáo viên chia sẻ nhiều</h2>
            <ul className="teacher-mini-list">
              {topTeachers.map((teacher) => {
                const subject = subjectOf(teacher.subjectId);
                return (
                  <li key={teacher.id}>
                    <ElementTile subject={subject} size="sm" />
                    <div>
                      <Link to={`/giao-vien/${teacher.id}`}>{teacher.name}</Link>
                      <span>
                        {subject.name}, {teacher.school}
                      </span>
                    </div>
                  </li>
                );
              })}
            </ul>
          </section>
        </aside>
      </section>

      <section className="workspace" aria-labelledby="lop-hoc-truc-tuyen">
        <div className="container workspace-inner">
          <div className="workspace-copy">
            <h2 id="lop-hoc-truc-tuyen" className="block-title">
              Lớp học trực tuyến cho cả thầy và trò
            </h2>
            <div className="segmented-tabs" role="tablist" aria-label="Xem theo vai trò">
              <button
                type="button"
                role="tab"
                id="tab-teacher"
                aria-selected={view === "teacher"}
                aria-controls="workspace-panel"
                onClick={() => setView("teacher")}
              >
                Giáo viên
              </button>
              <button
                type="button"
                role="tab"
                id="tab-student"
                aria-selected={view === "student"}
                aria-controls="workspace-panel"
                onClick={() => setView("student")}
              >
                Học sinh
              </button>
            </div>
            {view === "teacher" ? (
              <ul className="check-list">
                <li>Quản lý nhiều lớp, mỗi lớp một mã riêng</li>
                <li>Giao bài kiểm tra hoặc bài tập có hạn nộp</li>
                <li>Theo dõi ai đã nộp, ai chưa, xem bảng điểm từng bài</li>
                <li>Chọn công khai đề lên thư viện cho học sinh khác ôn tập</li>
              </ul>
            ) : (
              <ul className="check-list">
                <li>Xem bài được giao của mọi lớp ở một nơi, kèm hạn nộp</li>
                <li>Làm bài có đồng hồ, đáp án tự lưu khi mất mạng</li>
                <li>Xem điểm và lời giải sau khi giáo viên đóng đề</li>
                <li>Ôn lại đề công khai của thầy cô trường mình và trường khác</li>
              </ul>
            )}
            <Link className="btn btn-primary" to={view === "teacher" ? "/dang-ky?vai-tro=giao-vien" : "/dang-ky"}>
              {view === "teacher" ? "Tạo lớp đầu tiên" : "Tạo tài khoản học sinh"}
            </Link>
          </div>
          <div id="workspace-panel" role="tabpanel" aria-labelledby={view === "teacher" ? "tab-teacher" : "tab-student"}>
            <WorkspacePreview view={view} />
          </div>
        </div>
      </section>
    </main>
  );
}
