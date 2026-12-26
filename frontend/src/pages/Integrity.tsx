import { useState } from "react";
import { Link, useParams } from "react-router-dom";

import AssignmentTabs from "../components/AssignmentTabs";
import EmptyState from "../components/EmptyState";
import PageLoading from "../components/PageLoading";
import VerdictForm, { VerdictPill } from "../components/VerdictForm";
import { assignmentsApi, integrityApi, points, type IntegrityPerson, type LeaveRow, type SimilarPair } from "../lms";
import { useDocumentTitle } from "../useDocumentTitle";
import { useLoad } from "../useLoad";
import PageProblem from "../components/PageProblem";

function duration(seconds: number): string {
  if (seconds < 60) return `${seconds} giây`;
  const rest = seconds % 60;
  return `${Math.floor(seconds / 60)} phút${rest ? ` ${rest} giây` : ""}`;
}

function Person({ person }: { person: IntegrityPerson }) {
  return (
    <span className="pair-person">
      <b>{person.full_name}</b>
      <small>
        {person.student_code || "Chưa có mã số"}
        {person.score10 !== null && `, ${points(person.score10)} điểm`}
      </small>
    </span>
  );
}

function PairRow({ pair, base }: { pair: SimilarPair; base: string }) {
  return (
    <li className={pair.review ? "pair is-reviewed" : "pair"}>
      <div className="pair-people">
        <Person person={pair.first} />
        <Person person={pair.second} />
      </div>
      <div className="pair-match">
        <p>
          Giống <b>{pair.same}</b>/{pair.shared} câu, có <b>{pair.same_wrong}</b> câu cùng sai một phương án
        </p>
        <span className="pair-track" aria-hidden="true">
          <span style={{ width: `${(pair.same / pair.shared) * 100}%` }} />
          <i style={{ left: `${Math.min(100, (pair.expected / pair.shared) * 100)}%` }} />
        </span>
        <small>Hai người cùng năng lực thường giống khoảng {points(pair.expected)} câu</small>
      </div>
      <div className="pair-side">
        <span className={`status-pill ${pair.level === "strong" ? "status-warn" : "status-muted"}`}>
          {pair.level === "strong" ? "Rất khó trùng hợp" : "Nên xem thêm"}
        </span>
        {pair.review && <VerdictPill verdict={pair.review.verdict} />}
        <Link className="btn btn-secondary btn-small" to={`${base}/${pair.first.attempt_id}/${pair.second.attempt_id}`}>
          So hai bài
        </Link>
      </div>
    </li>
  );
}

function LeaveItem({ row, assignmentId, onSaved }: { row: LeaveRow; assignmentId: number; onSaved: () => void }) {
  const [open, setOpen] = useState(false);
  return (
    <li className={row.review ? "pair is-reviewed" : "pair"}>
      <div className="pair-people">
        <Person person={row.person} />
      </div>
      <div className="pair-match">
        <p>
          Rời trang <b>{row.leaves}</b> lần, tổng cộng <b>{duration(row.away_seconds)}</b>
        </p>
        {row.checked > 0 && (
          <small>
            Đúng {row.right}/{row.checked} câu trả lời ngay sau khi quay lại. Với năng lực thể hiện ở các câu khác, mức thường gặp là {points(row.expected)} câu.
          </small>
        )}
      </div>
      <div className="pair-side">
        {row.unusual && <span className="status-pill status-warn">Đúng nhiều sau khi rời trang</span>}
        {row.review && <VerdictPill verdict={row.review.verdict} />}
        <Link className="btn btn-secondary btn-small" to={`/bai-lam/${row.person.attempt_id}`}>
          Xem bài làm
        </Link>
        <button type="button" className="btn btn-quiet btn-small" aria-expanded={open} onClick={() => setOpen(!open)}>
          {row.review ? "Sửa kết luận" : "Kết luận"}
        </button>
      </div>
      {open && (
        <VerdictForm
          assignmentId={assignmentId}
          firstId={row.person.attempt_id}
          secondId={null}
          current={row.review}
          onSaved={() => {
            setOpen(false);
            onSaved();
          }}
        />
      )}
    </li>
  );
}

export default function IntegrityPage() {
  const { id } = useParams();
  const assignmentId = Number(id);
  const { data: item, error, loading, reload: reloadItem } = useLoad(() => assignmentsApi.get(assignmentId), [assignmentId]);
  const { data: report, error: reportError, reload } = useLoad(() => integrityApi.report(assignmentId), [assignmentId]);
  useDocumentTitle(item ? `Đối chiếu: ${item.title}` : "Đối chiếu bài làm");

  if (loading && !item) return <PageLoading />;
  if (error?.status === 404 || !item) return <PageProblem error={error} onRetry={() => void reloadItem()} />;
  const waiting = report ? report.pairs.filter((pair) => !pair.review).length + report.leaves.filter((row) => !row.review).length : 0;

  return (
    <div className="page page-full">
      <nav className="breadcrumb" aria-label="Vị trí">
        <Link to="/bai-giao">Bài đã giao</Link>
        <span aria-hidden="true">/</span>
        <Link to={`/bai-giao/${item.id}`}>{item.title}</Link>
        <span aria-hidden="true">/</span>
        <span aria-current="page">Đối chiếu bài làm</span>
      </nav>
      <header className="monitor-head">
        <div>
          <h1 className="page-title">{item.title}</h1>
          <p className="page-intro">
            Lớp {item.class_name}. {report ? `${report.submitted} bài đã nộp` : ""}
            {report?.ready ? `, đã so ${report.compared.toLocaleString("vi-VN")} cặp bài.` : "."}
          </p>
        </div>
      </header>
      <AssignmentTabs id={item.id} />

      {reportError && (
        <div className="alert alert-danger" role="alert">
          {reportError.message}{" "}
          <button type="button" className="text-button" onClick={() => void reload()}>
            Thử lại
          </button>
        </div>
      )}
      {!report ? (
        !reportError && <PageLoading inline />
      ) : (
        <>
          <p className="alert integrity-note">
            Danh sách dưới đây chỉ gợi ý bài nào nên xem lại, tính từ thống kê. Hệ thống không trừ điểm và không báo cho sinh viên. Bạn là người kết luận.
          </p>
          <section aria-labelledby="bai-giong">
            <h2 id="bai-giong" className="section-title">
              Bài giống nhau khác thường
            </h2>
            {!report.ready ? (
              <EmptyState title="Chưa đủ dữ liệu để so bài">
                Cần từ {report.min_people} bài đã nộp và từ {report.min_items} câu trắc nghiệm. Bài này có {report.submitted} bài nộp, {report.items} câu trắc nghiệm.
              </EmptyState>
            ) : report.pairs.length === 0 ? (
              <p className="roster-empty">Không có cặp bài nào giống nhau tới mức khác thường.</p>
            ) : (
              <ul className="pairs">
                {report.pairs.map((pair) => (
                  <PairRow key={`${pair.first.attempt_id}-${pair.second.attempt_id}`} pair={pair} base={`/bai-giao/${item.id}/doi-chieu`} />
                ))}
              </ul>
            )}
          </section>
          {(item.proctoring || report.leaves.length > 0) && (
            <section aria-labelledby="roi-trang">
              <h2 id="roi-trang" className="section-title">
                Rời trang nhiều lần
              </h2>
              {report.leaves.length === 0 ? (
                <p className="roster-empty">Không có ai rời trang từ 3 lần trở lên và quá 30 giây.</p>
              ) : (
                <ul className="pairs">
                  {report.leaves.map((row) => (
                    <LeaveItem key={row.person.attempt_id} row={row} assignmentId={item.id} onSaved={() => void reload()} />
                  ))}
                </ul>
              )}
            </section>
          )}
          {waiting === 0 && report.pairs.length + report.leaves.length > 0 && <p className="roster-empty">Bạn đã xem hết danh sách.</p>}
          <details className="stats-help">
            <summary>Cách tính và giới hạn</summary>
            <p>
              <b>So bài.</b> Hệ thống ước lượng năng lực từng người và mức hấp dẫn của từng phương án sai trong lớp, rồi tính xem hai người làm độc lập thì trùng nhau
              bao nhiêu câu. Cùng chọn một phương án sai ít người chọn có trọng số cao hơn cùng làm đúng câu dễ.
            </p>
            <p>
              <b>Mức “Rất khó trùng hợp”.</b> Nếu cả phòng làm bài trung thực, xác suất có dù chỉ một cặp giống tới mức đó dưới 1%. Mức “Nên xem thêm” là dưới 10%.
            </p>
            <p>
              <b>Bỏ sót.</b> Thử trên dữ liệu mô phỏng, cách tính này tìm được khoảng 6 trong 10 cặp chép bài. Chép vài câu, hoặc chép người làm gần như đúng hết thì không
              phân biệt được. Hai người học chung và cùng hiểu sai cũng có thể xuất hiện ở đây.
            </p>
          </details>
        </>
      )}
    </div>
  );
}
