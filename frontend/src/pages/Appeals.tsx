import { useState } from "react";
import { Link, useSearchParams } from "react-router-dom";

import { useAuth } from "../auth";
import { appealOutcome } from "../components/AppealBox";
import EmptyState from "../components/EmptyState";
import PageLoading from "../components/PageLoading";
import { appealsApi, plainText, points, shortDateTime, type Appeal } from "../lms";
import { useDocumentTitle } from "../useDocumentTitle";
import { useLoad } from "../useLoad";

type Filter = "all" | Appeal["status"];

const FILTERS: { id: Filter; label: string }[] = [
  { id: "open", label: "Chưa trả lời" },
  { id: "resolved", label: "Đã trả lời" },
  { id: "all", label: "Tất cả" },
];

export default function AppealsPage() {
  useDocumentTitle("Phúc khảo");
  const { user } = useAuth();
  const isTeacher = user?.role === "teacher";
  const [params] = useSearchParams();
  const only = Number(params.get("bai")) || null;
  const { data, error, loading, reload } = useLoad(() => appealsApi.list());
  const [picked, setPicked] = useState<Filter | null>(null);

  const scope = (data ?? []).filter((item) => only === null || item.assignment_id === only);
  const count = (id: Filter) => scope.filter((item) => id === "all" || item.status === id).length;
  // Giảng viên vào để xử lý nên mở sẵn mục chưa trả lời; sinh viên vào để xem kết quả nên thấy tất cả.
  const filter = picked ?? (isTeacher && count("open") > 0 ? "open" : "all");
  const visible = scope.filter((item) => filter === "all" || item.status === filter);

  return (
    <div className="page page-wide">
      <header className="page-header">
        <h1 className="page-title">Phúc khảo</h1>
        <p className="page-intro">
          {isTeacher
            ? "Yêu cầu xem lại điểm của sinh viên. Mở từng yêu cầu để đối chiếu bài làm rồi trả lời."
            : "Các yêu cầu xem lại điểm bạn đã gửi. Để gửi yêu cầu mới, mở kết quả của bài và chọn câu cần phúc khảo."}
        </p>
      </header>

      {only !== null && scope[0] && (
        <p className="appeal-scope">
          Đang xem riêng bài <b>{scope[0].assignment_title}</b>, lớp {scope[0].class_name}. <Link to="/phuc-khao">Xem tất cả bài</Link>
        </p>
      )}

      {loading && !data ? (
        <PageLoading inline />
      ) : error ? (
        <div className="alert alert-danger" role="alert">
          {error.message}{" "}
          <button type="button" className="text-button" onClick={() => void reload()}>
            Thử lại
          </button>
        </div>
      ) : scope.length === 0 ? (
        <EmptyState title="Chưa có yêu cầu phúc khảo">
          {isTeacher ? (
            "Khi sinh viên yêu cầu xem lại điểm một câu, yêu cầu sẽ hiển thị tại đây."
          ) : (
            <>
              Bài đã công bố điểm nằm trong mục <Link to="/bai-tap">Bài được giao</Link>.
            </>
          )}
        </EmptyState>
      ) : (
        <>
          <div className="chip-row" role="group" aria-label="Lọc yêu cầu">
            {FILTERS.map((option) => (
              <button key={option.id} type="button" className="chip" aria-pressed={filter === option.id} onClick={() => setPicked(option.id)}>
                {option.label}
                <span className="chip-count">{count(option.id)}</span>
              </button>
            ))}
          </div>
          {visible.length === 0 ? (
            <p className="roster-empty">Không có yêu cầu nào trong mục này.</p>
          ) : (
            <ul className="appeal-list">
              {visible.map((item) => (
                <li key={item.id}>
                  <Link
                    to={isTeacher ? `/bai-lam/${item.attempt_id}#cau-${item.position}` : `/ket-qua/${item.attempt_id}#kq-${item.position}`}
                    className={`appeal-row is-${item.status}`}
                  >
                    <span className="appeal-row-main">
                      <b>{isTeacher ? item.student_name : item.assignment_title}</b>
                      <span className="appeal-row-reason">{plainText(item.reason, 160)}</span>
                      <span className="appeal-row-meta">
                        Câu {item.position}: {plainText(item.question_content, 80)}
                      </span>
                    </span>
                    <span className="appeal-row-side">
                      <span className={`status-pill status-${item.status === "open" ? "warn" : "open"}`}>
                        {item.status === "open" ? "Chưa trả lời" : "Đã trả lời"}
                      </span>
                      <span className="appeal-row-points">
                        {item.status === "open" ? `Đang có ${points(item.old_points)}/${points(item.max_points)} điểm` : appealOutcome(item)}
                      </span>
                      <span className="appeal-row-meta">
                        {isTeacher ? `${item.class_name}, ${item.assignment_title}` : item.class_name}, gửi {shortDateTime(item.created_at)}
                      </span>
                    </span>
                  </Link>
                </li>
              ))}
            </ul>
          )}
        </>
      )}
    </div>
  );
}
