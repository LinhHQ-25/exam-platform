import { Link } from "react-router-dom";

import ElementTile from "../components/ElementTile";
import EmptyState from "../components/EmptyState";
import PageLoading from "../components/PageLoading";
import { examsApi, points, shortDateTime } from "../lms";
import { useDocumentTitle } from "../useDocumentTitle";
import { useLoad } from "../useLoad";
import { SideSummary, type SummaryRow } from "../components/SideSummary";

function byCourse(list: { course_name: string }[] | null | undefined): SummaryRow[] {
  const counts = new Map<string, number>();
  for (const item of list ?? []) counts.set(item.course_name, (counts.get(item.course_name) ?? 0) + 1);
  return [...counts.entries()].map(([label, value]) => ({ label, value }));
}

export default function ExamsPage() {
  useDocumentTitle("Đề thi");
  const { data, error, loading, reload } = useLoad(() => examsApi.list());

  return (
    <div className="page page-wide">
      <header className="page-header page-header-row">
        <div>
          <h1 className="page-title">Đề thi</h1>
          <p className="page-intro">Một đề có thể giao cho nhiều lớp học phần với khung giờ riêng cho từng lớp.</p>
        </div>
        <Link className="btn btn-primary" to="/de-thi/moi">
          Soạn đề mới
        </Link>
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
        <ul className="exam-list">
          {data.map((exam) => (
            <li key={exam.id}>
              <Link to={`/de-thi/${exam.id}`} className="exam-row">
                <ElementTile subject={{ name: exam.course_name }} size="sm" />
                <span className="exam-row-title">
                  {exam.title}
                  <small>{exam.course_name}</small>
                </span>
                <span className="exam-row-meta">
                  {exam.question_count} câu{exam.essay_count ? `, ${exam.essay_count} tự luận` : ""}, {points(exam.total_points)} điểm
                </span>
                <span className="exam-row-side">
                  {exam.assignment_count ? `Đã giao ${exam.assignment_count} lần` : `Sửa ${shortDateTime(exam.updated_at)}`}
                </span>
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
        <aside className="page-split-aside">
          <SideSummary
            title="Tổng hợp"
            rows={[
              { label: "Đề thi", value: (data ?? []).length },
              { label: "Đã giao cho lớp", value: (data ?? []).filter((exam) => exam.assignment_count > 0).length },
              { label: "Chưa giao", value: (data ?? []).filter((exam) => exam.assignment_count === 0).length },
              { label: "Tổng số câu", value: (data ?? []).reduce((total, exam) => total + exam.question_count, 0) },
            ]}
          />
          {byCourse(data).length > 0 && <SideSummary title="Theo học phần" rows={byCourse(data)} />}
        </aside>
      </div>
    </div>
  );
}
