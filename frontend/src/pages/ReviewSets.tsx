import { Link } from "react-router-dom";

import EmptyState from "../components/EmptyState";
import PageLoading from "../components/PageLoading";
import { reviewApi, siteApi } from "../lms";
import { useDocumentTitle } from "../useDocumentTitle";
import { useLoad } from "../useLoad";

export default function ReviewSetsPage() {
  useDocumentTitle("Ôn tập");
  const { data, error, loading, reload } = useLoad(() => reviewApi.list());
  const { data: samples } = useLoad(() => siteApi.samples());
  return (
    <div className="page page-wide">
      <header className="page-header">
        <h1 className="page-title">Ôn tập</h1>
        <p className="page-intro">
          Đề đã đóng, làm lại bao nhiêu lần cũng được và không tính điểm. Ôn từng câu thì xem đáp án ngay, làm cả đề thì có tính giờ.
        </p>
      </header>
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
                  {set.course_name ?? `Lớp ${set.class_name}`}, {set.question_count} câu
                </p>
              </div>
              <div className="try-item-actions">
                <Link className="btn btn-primary" to={`/on-tap/${set.assignment_id}/on-tap`}>
                  Ôn từng câu
                </Link>
                <Link className="btn btn-secondary" to={`/on-tap/${set.assignment_id}/kiem-tra`}>
                  Làm cả đề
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
      {samples && samples.length > 0 && (
        <section className="home-section">
          <div className="home-section-head">
            <h2>Đề mẫu</h2>
          </div>
          <ul className="class-cards">
            {samples.map((set) => (
              <li key={set.slug}>
                <Link to={`/thi-thu/${set.slug}/on-tap`}>
                  <b>{set.title}</b>
                  <span>
                    {set.question_count} câu, {set.minutes} phút
                  </span>
                </Link>
              </li>
            ))}
          </ul>
        </section>
      )}
    </div>
  );
}
