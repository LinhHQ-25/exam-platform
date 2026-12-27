import { Link, useSearchParams } from "react-router-dom";

import AssignmentList from "../components/AssignmentList";
import EmptyState from "../components/EmptyState";
import { InlineProblem } from "../components/PageProblem";
import PageLoading from "../components/PageLoading";
import { assignmentsApi, type Assignment } from "../lms";
import { useDocumentTitle } from "../useDocumentTitle";
import { useLoad } from "../useLoad";

const VIEWS: { id: string; label: string; empty: string; match: (item: Assignment) => boolean; order: (a: Assignment, b: Assignment) => number }[] = [
  {
    id: "can-lam",
    label: "Cần làm",
    empty: "Không có bài nào đang chờ bạn làm",
    match: (item) => item.state === "open" && item.my_status !== "submitted",
    order: (a, b) => a.closes_at.localeCompare(b.closes_at),
  },
  { id: "sap-mo", label: "Sắp mở", empty: "Chưa có bài nào sắp mở", match: (item) => item.state === "upcoming", order: (a, b) => a.opens_at.localeCompare(b.opens_at) },
  {
    id: "da-xong",
    label: "Đã xong",
    empty: "Bạn chưa nộp bài nào",
    match: (item) => item.my_status === "submitted" || item.my_status === "missed",
    order: (a, b) => b.closes_at.localeCompare(a.closes_at),
  },
];

export default function StudentAssignmentsPage() {
  useDocumentTitle("Bài được giao");
  const { data, error, reload } = useLoad(() => assignmentsApi.list());
  const [params, setParams] = useSearchParams();
  const view = VIEWS.find((item) => item.id === params.get("muc")) ?? VIEWS[0];
  const items = (data ?? []).filter(view.match).sort(view.order);

  return (
    <div className="page page-wide">
      <header className="page-header">
        <h1 className="page-title">Bài được giao</h1>
      </header>
      {error && !data ? (
        <InlineProblem error={error} onRetry={() => void reload()} />
      ) : !data ? (
        <PageLoading inline />
      ) : data.length === 0 ? (
        <EmptyState title="Chưa có bài nào được giao">
          Bài được giảng viên giao cho lớp sẽ hiện ở đây. Chưa tham gia lớp? <Link to="/lop-hoc">Nhập mã lớp</Link>.
        </EmptyState>
      ) : (
        <>
          <div className="chip-row" role="group" aria-label="Lọc bài">
            {VIEWS.map((item) => (
              <button key={item.id} type="button" className="chip" aria-pressed={view === item} onClick={() => setParams({ muc: item.id }, { replace: true })}>
                {item.label}
              </button>
            ))}
          </div>
          {items.length ? <AssignmentList items={items} teacher={false} /> : <EmptyState title={view.empty}>Chọn mục khác ở trên để xem.</EmptyState>}
        </>
      )}
    </div>
  );
}
