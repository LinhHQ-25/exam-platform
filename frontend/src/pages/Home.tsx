import { useState, type FormEvent } from "react";
import { Link, useNavigate } from "react-router-dom";

import { Check } from "lucide-react";

import CountUp from "../components/CountUp";
import ElementTile from "../components/ElementTile";
import HeroScene from "../components/HeroScene";
import Reveal from "../components/Reveal";
import { AnswerDemo, CreateClassDemo, ScoreDemo } from "../components/StepDemos";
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

const FAIRNESS = [
  { title: "Giờ tính theo máy chủ", text: "Chỉnh đồng hồ trên máy không kéo dài được thời gian làm bài." },
  { title: "Mất mạng không mất bài", text: "Mỗi lựa chọn được lưu ngay, vào lại là làm tiếp câu đang dở." },
  { title: "Đáp án được giữ kín", text: "Trình duyệt chỉ nhận đáp án đúng sau khi đề đã đóng." },
  { title: "Mỗi đề một lượt", text: "Mỗi học sinh có đúng một lượt làm cho mỗi đề, dù mở trên nhiều máy." },
];

function Marquee() {
  const topics = SETS.map((set) => ({ id: set.id, title: set.title, subject: subjectOf(set.subjectId) }));
  const loop = [...topics, ...topics];
  return (
    <div className="marquee" aria-hidden="true">
      <div className="marquee-track">
        {loop.map((topic, index) => (
          <span key={`${topic.id}-${index}`} className="marquee-item">
            <ElementTile subject={topic.subject} size="sm" />
            {topic.title}
          </span>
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
  const questionCount = SETS.reduce((sum, set) => sum + set.questions.length, 0);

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
      <section className="hero">
        <div className="container hero-inner">
          <div className="hero-copy">
            <p className="hero-kicker">Thư viện đề và lớp học trực tuyến</p>
            <h1 className="hero-title">Giao bài, làm bài và ôn tập trắc nghiệm, chấm điểm ngay khi nộp.</h1>
            <p className="hero-text">
              Thầy cô mở lớp, soạn đề từ ngân hàng câu hỏi và công khai đề cho học sinh khắp nơi cùng ôn. Học sinh làm bài
              trên điện thoại hay máy tính, có lời giải cho từng câu.
            </p>
            <div className="hero-actions">
              <Link className="btn btn-primary btn-large" to="/dang-ky?vai-tro=giao-vien">
                Tạo lớp cho giáo viên
              </Link>
              <Link className="btn btn-secondary btn-large" to="/thu-vien">
                Ôn tập ngay
              </Link>
            </div>
            <form className="hero-search" role="search" onSubmit={handleFind}>
              <label className="sr-only" htmlFor="hero-q">
                Tìm đề ôn tập
              </label>
              <input
                id="hero-q"
                type="search"
                value={finder.q}
                onChange={(event) => setFinder({ ...finder, q: event.target.value })}
                placeholder="Tìm đề: cực trị, câu bị động, bảng tuần hoàn"
              />
              <button type="submit">Tìm đề</button>
            </form>
          </div>
          <HeroScene />
        </div>
      </section>

      <Marquee />

      <section className="stats-band" aria-label="Thư viện hiện có">
        <div className="container stats-inner">
          {[
            { value: SETS.length, label: "đề công khai" },
            { value: questionCount, label: "câu hỏi có lời giải" },
            { value: SUBJECTS.length, label: "môn học" },
            { value: TEACHERS.length, label: "giáo viên chia sẻ" },
          ].map((stat, index) => (
            <Reveal key={stat.label} delay={index * 120} className="stat-item">
              <b>
                <CountUp value={stat.value} />
              </b>
              <span>{stat.label}</span>
            </Reveal>
          ))}
        </div>
      </section>

      <section className="steps" aria-labelledby="ba-buoc">
        <div className="container">
          <Reveal>
            <h2 id="ba-buoc" className="section-heading">
              Ba bước cho một bài kiểm tra
            </h2>
            <p className="section-lead">Từ lúc tạo lớp đến lúc có bảng điểm, không cần in phiếu hay chấm tay.</p>
          </Reveal>
          <ol className="steps-list">
            <Reveal delay={0} className="step">
              <span className="step-number">1</span>
              <h3>Mở lớp, gửi mã</h3>
              <p>Giáo viên tạo lớp và nhận mã 6 kí tự. Học sinh nhập mã hoặc bấm đường dẫn mời là vào lớp.</p>
              <CreateClassDemo />
            </Reveal>
            <Reveal delay={150} className="step">
              <span className="step-number">2</span>
              <h3>Học sinh làm bài</h3>
              <p>Đề có đồng hồ đếm ngược, đáp án được lưu ngay sau mỗi lần chọn, hết giờ tự nộp.</p>
              <AnswerDemo />
            </Reveal>
            <Reveal delay={300} className="step">
              <span className="step-number">3</span>
              <h3>Có điểm ngay</h3>
              <p>Bài được chấm khi nộp. Giáo viên xem bảng điểm và phổ điểm của cả lớp cho từng đề.</p>
              <ScoreDemo />
            </Reveal>
          </ol>
        </div>
      </section>

      <section className="workspace" aria-labelledby="lop-hoc-truc-tuyen">
        <div className="container workspace-inner">
          <Reveal className="workspace-copy">
            <h2 id="lop-hoc-truc-tuyen" className="section-heading">
              Một lớp học trực tuyến cho cả thầy và trò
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
          </Reveal>
          <Reveal delay={150}>
            <div
              id="workspace-panel"
              role="tabpanel"
              aria-labelledby={view === "teacher" ? "tab-teacher" : "tab-student"}
              key={view}
              className="workspace-panel"
            >
              <WorkspacePreview view={view} />
            </div>
          </Reveal>
        </div>
      </section>

      <section className="container home-section" aria-labelledby="theo-mon">
        <Reveal>
          <div className="home-section-head">
            <div>
              <h2 id="theo-mon" className="section-heading">
                Ôn theo môn
              </h2>
              <p className="section-lead">Mỗi ô là một môn, số ở góc là số đề công khai.</p>
            </div>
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
        </Reveal>
        <div className="element-grid">
          {SUBJECTS.map((subject, index) => {
            const count = subjectCounts.get(subject.id) ?? 0;
            const to = `/thu-vien?mon=${subject.id}${grade ? `&lop=${grade}` : ""}`;
            return (
              <Reveal key={subject.id} delay={index * 60}>
                {count > 0 ? (
                  <Link to={to} className="element-link">
                    <ElementTile subject={subject} count={count} size="lg" />
                    <span className="sr-only">
                      {subject.name}, {count} đề
                    </span>
                    <span className="element-caption">{count} đề</span>
                  </Link>
                ) : (
                  <div className="element-link is-empty">
                    <ElementTile subject={subject} count={0} size="lg" />
                    <span className="sr-only">{subject.name}, chưa có đề</span>
                    <span className="element-caption">Chưa có đề</span>
                  </div>
                )}
              </Reveal>
            );
          })}
        </div>
      </section>

      <section className="container home-columns">
        <Reveal>
          <div className="home-section-head">
            <h2 className="section-heading">Đề mới chia sẻ</h2>
            <Link to="/thu-vien" className="text-link">
              Xem tất cả {SETS.length} đề
            </Link>
          </div>
          <div className="set-list">
            {latest.map((set) => (
              <SetRow key={set.id} set={set} />
            ))}
          </div>
        </Reveal>

        <Reveal delay={150} className="home-aside">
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
        </Reveal>
      </section>

      <section className="board-section" aria-labelledby="cong-bang">
        <div className="container">
          <Reveal className="board">
            <h2 id="cong-bang" className="board-title">
              Công bằng trong giờ kiểm tra
              <svg className="chalk-underline" viewBox="0 0 300 12" aria-hidden="true">
                <path d="M3 8c60-5 130-6 200-3 32 1 64 2 94-1" />
              </svg>
            </h2>
            <ul className="board-list">
              {FAIRNESS.map((item) => (
                <li key={item.title}>
                  <Check className="chalk-tick" aria-hidden="true" />
                  <div>
                    <h3>{item.title}</h3>
                    <p>{item.text}</p>
                  </div>
                </li>
              ))}
            </ul>
            <span className="board-chalk" aria-hidden="true" />
          </Reveal>
        </div>
      </section>

      <section className="closing">
        <Reveal className="container closing-inner">
          <h2 className="section-heading">Mở lớp đầu tiên của bạn</h2>
          <p>Tạo tài khoản giáo viên để mở lớp và soạn đề, hoặc tài khoản học sinh để vào lớp bằng mã.</p>
          <div className="hero-actions">
            <Link className="btn btn-primary btn-large" to="/dang-ky?vai-tro=giao-vien">
              Đăng ký giáo viên
            </Link>
            <Link className="btn btn-secondary btn-large" to="/dang-ky">
              Đăng ký học sinh
            </Link>
          </div>
        </Reveal>
      </section>
    </main>
  );
}
