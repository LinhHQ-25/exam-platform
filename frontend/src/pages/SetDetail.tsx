import { Link, useParams } from "react-router-dom";

import ElementTile, { subjectStyle } from "../components/ElementTile";
import SetRow from "../components/SetRow";
import { findSet, formatDate, SETS, subjectOf, teacherOf } from "../data/library";
import { useDocumentTitle } from "../useDocumentTitle";
import NotFoundPage from "./NotFound";

export default function SetDetailPage() {
  const { id } = useParams();
  const set = findSet(id);
  useDocumentTitle(set?.title ?? "Không tìm thấy đề");
  if (!set) return <NotFoundPage />;

  const subject = subjectOf(set.subjectId);
  const teacher = teacherOf(set.teacherId);
  const related = SETS.filter(
    (item) => item.id !== set.id && (item.subjectId === set.subjectId || item.teacherId === set.teacherId),
  ).slice(0, 3);

  return (
    <main className="container detail">
      <nav className="breadcrumb" aria-label="Vị trí">
        <Link to="/">Trang chủ</Link>
        <span aria-hidden="true">/</span>
        <Link to="/thu-vien">Thư viện đề</Link>
        <span aria-hidden="true">/</span>
        <Link to={`/thu-vien?mon=${subject.id}&lop=${set.grade}`}>
          {subject.name} {set.grade}
        </Link>
      </nav>

      <div className="detail-layout">
        <div>
          <header className="detail-head" style={subjectStyle(subject)}>
            <ElementTile subject={subject} size="lg" />
            <div>
              <p className="detail-chapter">{set.chapter}</p>
              <h1 className="page-title">{set.title}</h1>
              <div className="set-row-tags">
                <span className="tag tag-subject">
                  {subject.name} {set.grade}
                </span>
                <span className="tag">{set.kind}</span>
                <span className="tag tag-plain">{set.book}</span>
              </div>
            </div>
          </header>

          <p className="detail-description">{set.description}</p>

          <dl className="detail-stats">
            <div>
              <dt>Số câu</dt>
              <dd>{set.questions.length} câu trắc nghiệm</dd>
            </div>
            <div>
              <dt>Thời gian</dt>
              <dd>{set.minutes} phút</dd>
            </div>
            <div>
              <dt>Ngày đăng</dt>
              <dd>{formatDate(set.publishedAt)}</dd>
            </div>
          </dl>

          <div className="mode-choices">
            <Link className="mode-choice" to={`/de/${set.id}/on-tap`}>
              <strong>Ôn tập từng câu</strong>
              <span>Chọn đáp án là biết đúng sai ngay, kèm lời giải. Không giới hạn thời gian.</span>
            </Link>
            <Link className="mode-choice" to={`/de/${set.id}/kiem-tra`}>
              <strong>Làm như bài kiểm tra</strong>
              <span>Có đồng hồ {set.minutes} phút, nộp bài xong mới xem điểm và lời giải.</span>
            </Link>
          </div>

          <section className="detail-section" aria-labelledby="noi-dung-de">
            <h2 id="noi-dung-de" className="section-title">
              Câu hỏi trong đề
            </h2>
            <ol className="question-preview">
              {set.questions.map((question, index) => (
                <li key={index}>
                  <span className="question-preview-number">Câu {index + 1}</span>
                  {question.text}
                </li>
              ))}
            </ol>
          </section>
        </div>

        <aside className="detail-aside">
          {teacher && (
            <section className="side-box">
              <h2>Giáo viên chia sẻ</h2>
              <div className="teacher-card">
                <span className="avatar avatar-subject" style={{ background: subject.tint, color: subject.color }}>
                  {teacher.name.split(" ").pop()?.charAt(0)}
                </span>
                <div>
                  <Link to={`/giao-vien/${teacher.id}`}>{teacher.name}</Link>
                  <span>Giáo viên {subject.name}</span>
                </div>
              </div>
              <dl className="side-facts">
                <div>
                  <dt>Trường</dt>
                  <dd>
                    <Link to={`/thu-vien?truong=${encodeURIComponent(teacher.school)}`}>{teacher.school}</Link>
                  </dd>
                </div>
                <div>
                  <dt>Tỉnh, thành phố</dt>
                  <dd>
                    <Link to={`/thu-vien?tinh=${encodeURIComponent(teacher.province)}`}>{teacher.province}</Link>
                  </dd>
                </div>
              </dl>
            </section>
          )}
        </aside>
      </div>

      {related.length > 0 && (
        <section className="detail-section" aria-labelledby="de-lien-quan">
          <h2 id="de-lien-quan" className="block-title">
            Đề liên quan
          </h2>
          <div className="set-list">
            {related.map((item) => (
              <SetRow key={item.id} set={item} />
            ))}
          </div>
        </section>
      )}
    </main>
  );
}
