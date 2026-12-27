import { Link, useSearchParams } from "react-router-dom";

import AssignmentList from "../components/AssignmentList";
import EmptyState from "../components/EmptyState";
import { InlineProblem } from "../components/PageProblem";
import PageLoading from "../components/PageLoading";
import { assignmentsApi, type Assignment } from "../lms";
import { useDocumentTitle } from "../useDocumentTitle";
import { useLoad } from "../useLoad";

const VIEWS: { id: string; label: string; match: (item: Assignment) => boolean }[] = [
  { id: "dang-mo", label: "Đang mở", match: (item) => item.state === "open" },
  { id: "cho-duyet", label: "Chờ duyệt tự luận", match: (item) => (item.pending_review ?? 0) > 0 },
  { id: "sap-mo", label: "Sắp mở", match: (item) => item.state === "upcoming" },
  { id: "da-dong", label: "Đã đóng", match: (item) => item.state === "closed" },
];

export default function TeacherAssignmentsPage() {
  useDocumentTitle("Bài đã giao");
  const { data, error, reload } = useLoad(() => assignmentsApi.list());
  const [params, setParams] = useSearchParams();
  const all = data ?? [];
  // Chưa chọn thì mở mục đầu tiên có bài, để không phải nhìn một trang trống.
  const view = VIEWS.find((item) => item.id === params.get("muc")) ?? VIEWS.find((item) => all.some(item.match)) ?? VIEWS[0];
  const items = all.filter(view.match).sort((a, b) => (view.id === "da-dong" ? b.closes_at.localeCompare(a.closes_at) : a.opens_at.localeCompare(b.opens_at)));

  return (
    <div className="page page-wide">
      <header className="page-header page-header-row">
        <h1 className="page-title">Bài đã giao</h1>
        <Link className="btn btn-primary" to="/de-thi">
          Giao đề mới
        </Link>
      </header>
      {error && !data ? (
        <InlineProblem error={error} onRetry={() => void reload()} />
      ) : !data ? (
        <PageLoading inline />
      ) : all.length === 0 ? (
        <EmptyState title="Bạn chưa giao bài nào">
          Mở một đề trong mục <Link to="/de-thi">Đề thi</Link> rồi bấm Giao cho lớp.
        </EmptyState>
      ) : (
        <>
          <div className="chip-row" role="group" aria-label="Lọc bài giao">
            {VIEWS.map((item) => (
              <button key={item.id} type="button" className="chip" aria-pressed={view === item} onClick={() => setParams({ muc: item.id }, { replace: true })}>
                {item.label}
              </button>
            ))}
          </div>
          {items.length ? <AssignmentList key={view.id} items={items} teacher expanded /> : <EmptyState title="Không có bài nào trong mục này">Chọn mục khác ở trên để xem.</EmptyState>}
        </>
      )}
    </div>
  );
}
