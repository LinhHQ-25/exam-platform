import { Link } from "react-router-dom";

import EmptyState from "../components/EmptyState";
import PageLoading from "../components/PageLoading";
import { examsApi, points } from "../lms";
import { useDocumentTitle } from "../useDocumentTitle";
import { useLoad } from "../useLoad";

export default function ExamsPage() {
  useDocumentTitle("Đề thi");
  const { data, error, loading, reload } = useLoad(() => examsApi.list());

  return (
    <div className="page page-wide">
      <header className="page-header page-header-row">
        <div>
          <h1 className="page-title">Đề thi</h1>
        </div>
        <Link className="btn btn-primary" to="/de-thi/moi">
          Soạn đề mới
        </Link>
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
        <ul className="exam-list">
          {data.map((exam) => (
            <li key={exam.id}>
              <Link to={`/de-thi/${exam.id}`} className="exam-row">
                <span className="exam-row-title">
                  {exam.title}
                  {!exam.title.includes(exam.course_name) && <small>{exam.course_name}</small>}
                </span>
                <span className="exam-row-meta">
                  {exam.question_count} câu, {points(exam.total_points)} điểm
                </span>
                <span className="exam-row-side">{exam.assignment_count ? `Đã giao ${exam.assignment_count} lần` : "Chưa giao"}</span>
              </Link>
            </li>
          ))}
        </ul>
      ) : (
        <EmptyState title="Chưa có đề nào">
          Soạn đề đầu tiên từ ngân hàng câu hỏi của một học phần. Chưa có câu hỏi? Vào <Link to="/hoc-phan">Học phần</Link> để
          thêm.
        </EmptyState>
      )}
    </div>
  );
}
