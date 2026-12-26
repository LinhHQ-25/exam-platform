import { useState } from "react";
import { Link } from "react-router-dom";

import AssignmentList from "../components/AssignmentList";
import EmptyState from "../components/EmptyState";
import PageLoading from "../components/PageLoading";
import { assignmentsApi, type AssignmentState } from "../lms";
import { useDocumentTitle } from "../useDocumentTitle";
import { useLoad } from "../useLoad";
import { SideNotes, SideSummary } from "../components/SideSummary";

const FILTERS: { id: AssignmentState | "all" | "review"; label: string }[] = [
  { id: "all", label: "Tất cả" },
  { id: "open", label: "Đang mở" },
  { id: "upcoming", label: "Sắp mở" },
  { id: "review", label: "Chờ duyệt tự luận" },
  { id: "closed", label: "Đã đóng" },
];

export default function TeacherAssignmentsPage() {
  useDocumentTitle("Bài đã giao");
  const { data, error, loading, reload } = useLoad(() => assignmentsApi.list());
  const [filter, setFilter] = useState<(typeof FILTERS)[number]["id"]>("all");

  const items = (data ?? []).filter((item) =>
    filter === "all" ? true : filter === "review" ? (item.pending_review ?? 0) > 0 : item.state === filter,
  );
  const count = (id: (typeof FILTERS)[number]["id"]) =>
    (data ?? []).filter((item) => (id === "all" ? true : id === "review" ? (item.pending_review ?? 0) > 0 : item.state === id)).length;

  return (
    <div className="page page-wide">
      <header className="page-header page-header-row">
        <div>
          <h1 className="page-title">Bài đã giao</h1>
          <p className="page-intro">Theo dõi phòng thi, duyệt điểm tự luận và xuất bảng điểm theo từng lần giao đề.</p>
        </div>
        <Link className="btn btn-primary" to="/de-thi">
          Giao đề mới
        </Link>
      </header>
      <div className="chip-row" role="group" aria-label="Lọc bài giao">
        {FILTERS.map((item) => (
          <button key={item.id} type="button" className="chip" aria-pressed={filter === item.id} onClick={() => setFilter(item.id)}>
            {item.label}
            <span className="chip-count">{count(item.id)}</span>
          </button>
        ))}
      </div>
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
      ) : items.length > 0 ? (
        <AssignmentList items={items} teacher />
      ) : data && data.length > 0 ? (
        <EmptyState title="Không có bài nào trong mục này">Chọn mục khác ở trên để xem.</EmptyState>
      ) : (
        <EmptyState title="Bạn chưa giao bài nào">
          Mở một đề trong mục <Link to="/de-thi">Đề thi</Link> rồi bấm Giao cho lớp.
        </EmptyState>
      )}
        </div>
        <aside className="page-split-aside">
          <SideSummary
            title="Tổng hợp"
            rows={[
              { label: "Đang mở", value: count("open") },
              { label: "Sắp mở", value: count("upcoming") },
              { label: "Đã đóng", value: count("closed") },
              { label: "Câu tự luận chờ duyệt", value: (data ?? []).reduce((total, item) => total + (item.pending_review ?? 0), 0) },
              {
                label: "Lượt đã nộp",
                value: `${(data ?? []).reduce((total, item) => total + (item.submitted_count ?? 0), 0)}/${(data ?? []).reduce((total, item) => total + (item.student_count ?? 0), 0)}`,
              },
            ]}
          />
          <SideNotes
            title="Quy trình một lần giao đề"
            items={[
              "Chọn đề và lớp, đặt khung giờ mở và thời lượng làm bài.",
              "Theo dõi phòng thi: tiến độ, bài nộp và cảnh báo giám sát.",
              "Duyệt điểm câu tự luận, sau đó xuất bảng điểm Excel.",
            ]}
          />
        </aside>
      </div>
    </div>
  );
}
