import { Link } from "react-router-dom";

import EmptyState from "../components/EmptyState";
import PageLoading from "../components/PageLoading";
import { reviewApi, shortDateTime, siteApi } from "../lms";
import { useDocumentTitle } from "../useDocumentTitle";
import { useLoad } from "../useLoad";
import { SideNotes } from "../components/SideSummary";

export default function ReviewSetsPage() {
  useDocumentTitle("Ôn tập");
  const { data, error, loading, reload } = useLoad(() => reviewApi.list());
  const { data: samples } = useLoad(() => siteApi.samples());
  return (
    <div className="page page-wide">
      <header className="page-header">
        <h1 className="page-title">Ôn tập</h1>
        <p className="page-intro">
          Các đề đã đóng được giảng viên mở để ôn tập. Lượt ôn tập không tính điểm.
        </p>
      </header>
      <div className="page-split">
        <div className="page-split-main">
      {loading && !data ? (
        <PageLoading inline />
      ) : error ? (
        <div className="alert alert-danger" role="alert">
          {error.message}{" "}
          <button type="button" className="text-button" onClick={() => void reload()}>
            Thử lại
          </button>
        </div>
      ) : data && data.length > 0 ? (
        <ul className="list-panel">
          {data.map((set) => (
            <li key={set.assignment_id} className="try-item">
              <div className="try-item-text">
                <h2>{set.title}</h2>
                <p className="meta">
                  {set.class_name}
                  {set.course_name ? `, ${set.course_name}` : ""}. {set.question_count} câu, đóng {shortDateTime(set.closed_at)}
                </p>
              </div>
              <div className="try-item-actions">
                <Link className="btn btn-primary btn-small" to={`/on-tap/${set.assignment_id}/on-tap`}>
                  Chế độ ôn tập
                </Link>
                <Link className="btn btn-secondary btn-small" to={`/on-tap/${set.assignment_id}/kiem-tra`}>
                  Chế độ kiểm tra
                </Link>
              </div>
            </li>
          ))}
        </ul>
      ) : (
        <EmptyState title="Chưa có đề nào để ôn">
          Sau khi bài đóng, nếu giảng viên cho phép ôn lại, đề sẽ hiện ở đây kèm lời giải. Trong lúc chờ, bạn có thể{" "}
          <Link to="/thi-thu">làm thử đề mẫu</Link>.
        </EmptyState>
      )}
        </div>
        <aside className="page-split-aside">
          <SideNotes
            title="Hai chế độ ôn tập"
            items={[
              "Chế độ ôn tập: hiển thị đáp án và lời giải ngay sau mỗi câu.",
              "Chế độ kiểm tra: làm toàn bộ đề có giới hạn thời gian, xem kết quả khi nộp.",
              "Lượt ôn tập không tính điểm và không giới hạn số lần.",
            ]}
          />
          {samples && samples.length > 0 && (
          <section className="panel side-notes">
            <h2 className="panel-title">Đề mẫu</h2>
            <ul className="side-links">
              {samples.map((set) => (
                <li key={set.slug}>
                  <Link to={`/thi-thu/${set.slug}/on-tap`}>{set.title}</Link>
                  <small>
                    {set.question_count} câu, {set.minutes} phút
                  </small>
                </li>
              ))}
            </ul>
          </section>
          )}
        </aside>
      </div>
    </div>
  );
}
