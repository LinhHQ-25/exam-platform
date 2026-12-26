import { Link } from "react-router-dom";

import AssignmentList from "../components/AssignmentList";
import EmptyState from "../components/EmptyState";
import PageLoading from "../components/PageLoading";
import { assignmentsApi, type Assignment } from "../lms";
import { useDocumentTitle } from "../useDocumentTitle";
import { useLoad } from "../useLoad";
import { SideNotes, SideSummary } from "../components/SideSummary";

function group(items: Assignment[]) {
  const todo = items
    .filter((item) => item.state === "open" && item.my_status !== "submitted")
    .sort((a, b) => a.closes_at.localeCompare(b.closes_at));
  const upcoming = items.filter((item) => item.state === "upcoming").sort((a, b) => a.opens_at.localeCompare(b.opens_at));
  const done = items.filter((item) => item.my_status === "submitted" || item.my_status === "missed");
  return { todo, upcoming, done };
}

export default function StudentAssignmentsPage() {
  useDocumentTitle("Bài được giao");
  const { data, error, loading, reload } = useLoad(() => assignmentsApi.list());
  const groups = group(data ?? []);

  return (
    <div className="page page-wide">
      <header className="page-header">
        <h1 className="page-title">Bài được giao</h1>
        <p className="page-intro">Bài được giao từ các lớp học phần, sắp xếp theo mức độ ưu tiên.</p>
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
      ) : !data || data.length === 0 ? (
        <EmptyState title="Chưa có bài nào được giao">
          Bài được giảng viên giao cho lớp sẽ hiển thị tại đây. Chưa tham gia lớp? <Link to="/lop-hoc">Nhập mã lớp</Link>.
        </EmptyState>
      ) : (
        <div className="assign-groups">
          <section aria-labelledby="can-lam">
            <h2 id="can-lam" className="section-title">
              Cần làm ({groups.todo.length})
            </h2>
            {groups.todo.length ? (
              <AssignmentList items={groups.todo} teacher={false} />
            ) : (
              <p className="group-empty">Không có bài nào đang mở chờ bạn làm.</p>
            )}
          </section>
          {groups.upcoming.length > 0 && (
            <section aria-labelledby="sap-mo">
              <h2 id="sap-mo" className="section-title">
                Sắp mở ({groups.upcoming.length})
              </h2>
              <AssignmentList items={groups.upcoming} teacher={false} />
            </section>
          )}
          {groups.done.length > 0 && (
            <section aria-labelledby="da-xong">
              <h2 id="da-xong" className="section-title">
                Đã nộp hoặc đã đóng ({groups.done.length})
              </h2>
              <AssignmentList items={groups.done} teacher={false} />
            </section>
          )}
        </div>
      )}
        </div>
        <aside className="page-split-aside">
          <SideSummary
            title="Tổng hợp"
            rows={[
              { label: "Cần làm", value: groups.todo.length },
              { label: "Sắp mở", value: groups.upcoming.length },
              { label: "Đã nộp hoặc đã đóng", value: groups.done.length },
              { label: "Bài đã có điểm", value: (data ?? []).filter((item) => item.my_score !== null).length },
            ]}
          />
          <SideNotes
            title="Lưu ý khi làm bài"
            items={[
              "Mỗi bài có một lượt làm; thời gian vẫn được tính khi đóng trang.",
              "Câu trả lời được lưu ngay sau mỗi lần chọn, kể cả khi mất kết nối.",
              "Bài có giám sát cần cấp quyền camera trước khi bắt đầu.",
            ]}
          />
        </aside>
      </div>
    </div>
  );
}
