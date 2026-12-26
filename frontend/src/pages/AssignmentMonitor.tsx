import { BubbleMeter } from "../components/Bubbles";
import { AlertTriangle, Download, Radio } from "lucide-react";
import { useCallback, useEffect, useMemo, useRef, useState, type FormEvent } from "react";
import { Link, useNavigate, useParams, useSearchParams } from "react-router-dom";

import { download, errorText } from "../api";
import { stateBadge, timeLine } from "../components/AssignmentList";
import AssignmentTabs from "../components/AssignmentTabs";
import Avatar from "../components/Avatar";
import Button from "../components/Button";
import Confirm from "../components/Confirm";
import EmptyState from "../components/EmptyState";
import Modal from "../components/Modal";
import PageLoading from "../components/PageLoading";
import {
  APPEAL_DAYS,
  assignmentsApi,
  attemptsApi,
  dateTime,
  EVENT_LABEL,
  fromLocalInput,
  points,
  SHOW_RESULT_LABEL,
  toLocalInput,
  type Assignment,
  type EventKind,
  type RosterRow,
  type ShowResult,
} from "../lms";
import { normalize } from "../text";
import { useDocumentTitle } from "../useDocumentTitle";
import { useLiveRoom, type LiveMessage } from "../useLiveRoom";
import { useLoad } from "../useLoad";
import PageProblem, { InlineProblem } from "../components/PageProblem";
import { shownEmail } from "../api";

type Filter = "all" | "in_progress" | "submitted" | "not_started" | "flagged" | "pending";

const STATUS_LABEL: Record<RosterRow["status"], string> = {
  not_started: "Chưa làm",
  in_progress: "Đang làm",
  submitted: "Đã nộp",
};

function EditDialog({ item, onSaved, onCancel }: { item: Assignment; onSaved: (next: Assignment) => void; onCancel: () => void }) {
  const [values, setValues] = useState({
    title: item.title,
    opens_at: toLocalInput(new Date(item.opens_at)),
    closes_at: toLocalInput(new Date(item.closes_at)),
    duration_minutes: String(item.duration_minutes),
    show_result: item.show_result,
    proctoring: item.proctoring,
    open_book: item.open_book,
    allow_review: item.allow_review,
    appeal_days: String(item.appeal_days),
  });
  const [initial] = useState(values);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  async function submit(event: FormEvent) {
    event.preventDefault();
    const duration = Number(values.duration_minutes);
    if (values.title.trim().length < 2) return setError("Nhập tên bài.");
    if (!values.opens_at || !values.closes_at) return setError("Nhập đủ giờ mở và giờ đóng.");
    if (new Date(values.closes_at) <= new Date(values.opens_at)) return setError("Giờ đóng phải sau giờ mở.");
    if (!Number.isInteger(duration) || duration < 1 || duration > 600) return setError("Thời lượng từ 1 đến 600 phút.");
    setBusy(true);
    setError("");
    try {
      onSaved(
        await assignmentsApi.update(item.id, {
          title: values.title.trim(),
          // Ô giờ chỉ tới phút, nên chỉ gửi khi người dùng thật sự đổi, để không làm lệch số giây đang có.
          ...(values.opens_at !== initial.opens_at && { opens_at: fromLocalInput(values.opens_at) }),
          ...(values.closes_at !== initial.closes_at && { closes_at: fromLocalInput(values.closes_at) }),
          duration_minutes: duration,
          show_result: values.show_result,
          proctoring: values.proctoring,
          open_book: values.open_book,
          allow_review: values.allow_review,
          appeal_days: Number(values.appeal_days),
        }),
      );
    } catch (caught) {
      setError(errorText(caught, "Không lưu được."));
    } finally {
      setBusy(false);
    }
  }

  return (
    <form className="assign-form" onSubmit={submit} noValidate>
      {error && (
        <div className="alert alert-danger" role="alert">
          {error}
        </div>
      )}
      <label className="filter">
        <span>Tên bài</span>
        <input className="input" value={values.title} maxLength={200} onChange={(event) => setValues({ ...values, title: event.target.value })} />
      </label>
      <div className="form-row">
        <label className="filter">
          <span>Mở lúc</span>
          <input type="datetime-local" className="input" value={values.opens_at} onChange={(event) => setValues({ ...values, opens_at: event.target.value })} />
        </label>
        <label className="filter">
          <span>Đóng lúc</span>
          <input type="datetime-local" className="input" value={values.closes_at} onChange={(event) => setValues({ ...values, closes_at: event.target.value })} />
        </label>
      </div>
      <div className="form-row">
        <label className="filter">
          <span>Thời gian làm bài (phút)</span>
          <input
            type="number"
            className="input"
            min={1}
            max={600}
            value={values.duration_minutes}
            onChange={(event) => setValues({ ...values, duration_minutes: event.target.value })}
          />
        </label>
        <label className="filter">
          <span>Sinh viên xem điểm và đáp án</span>
          <select value={values.show_result} onChange={(event) => setValues({ ...values, show_result: event.target.value as ShowResult })}>
            {(Object.keys(SHOW_RESULT_LABEL) as ShowResult[]).map((key) => (
              <option key={key} value={key}>
                {SHOW_RESULT_LABEL[key]}
              </option>
            ))}
          </select>
        </label>
      </div>
      <label className="filter">
        <span>Nhận phúc khảo</span>
        <select value={values.appeal_days} onChange={(event) => setValues({ ...values, appeal_days: event.target.value })}>
          {APPEAL_DAYS.some((option) => option.value === item.appeal_days) ? null : <option value={item.appeal_days}>Trong {item.appeal_days} ngày</option>}
          {APPEAL_DAYS.map((option) => (
            <option key={option.value} value={option.value}>
              {option.value ? `${option.label} sau khi có điểm` : option.label}
            </option>
          ))}
        </select>
      </label>
      <p className="filter-hint">Tăng thời lượng hoặc dời giờ đóng về sau thì sinh viên đang làm cũng được thêm giờ. Giảm thì chỉ áp dụng cho người bắt đầu sau khi lưu.</p>
      <fieldset className="toggle-list">
        <legend className="field-label">Tuỳ chọn</legend>
        {(
          [
            ["proctoring", "Giám sát bằng camera và ghi lại khi rời trang"],
            ["open_book", "Cho phép dùng tài liệu giấy (không cảnh báo khi thấy sách vở)"],
            ["allow_review", "Cho sinh viên ôn lại đề sau khi bài đóng"],
          ] as const
        ).map(([key, label]) => (
          <label key={key} className="toggle">
            <input type="checkbox" role="switch" checked={values[key]} onChange={(event) => setValues({ ...values, [key]: event.target.checked })} />
            <span className="toggle-track" aria-hidden="true" />
            <span>{label}</span>
          </label>
        ))}
      </fieldset>
      <div className="form-actions form-actions-end">
        <button type="button" className="btn btn-quiet" onClick={onCancel}>
          Huỷ
        </button>
        <Button type="submit" loading={busy}>
          Lưu thay đổi
        </Button>
      </div>
    </form>
  );
}

/** Cộng giờ cho người đang làm, hoặc mở lại bài của người lỡ bấm nộp. */
function ExtraTime({ row, onDone, onCancel }: { row: RosterRow; onDone: () => void; onCancel: () => void }) {
  const reopening = row.status === "submitted";
  const [minutes, setMinutes] = useState("10");
  const [reason, setReason] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  async function submit(event: FormEvent) {
    event.preventDefault();
    const value = Number(minutes);
    if (!Number.isInteger(value) || value < 1 || value > 120) return setError("Nhập số phút từ 1 đến 120.");
    if (reopening && reason.trim().length < 5) return setError("Ghi lý do, để sau này còn đối chiếu.");
    setBusy(true);
    setError("");
    try {
      if (reopening) await attemptsApi.reopen(row.attempt_id!, value, reason.trim());
      else await attemptsApi.extend(row.attempt_id!, value);
      onDone();
    } catch (caught) {
      setError(errorText(caught, "Chưa thực hiện được. Thử lại."));
      setBusy(false);
    }
  }

  return (
    <form className="assign-form" onSubmit={submit} noValidate>
      <p>
        {reopening
          ? `${row.full_name} làm tiếp với những câu đã trả lời. Điểm đã chấm của bài này bị bỏ và chấm lại khi nộp.`
          : `Thời gian làm bài của ${row.full_name} dài thêm chừng này. Trang làm bài tự nhận giờ mới.`}
      </p>
      {error && (
        <div className="alert alert-danger" role="alert">
          {error}
        </div>
      )}
      <label className="filter">
        <span>{reopening ? "Thời gian làm tiếp (phút)" : "Cộng thêm (phút)"}</span>
        <input type="number" className="input" min={1} max={120} inputMode="numeric" value={minutes} onChange={(event) => setMinutes(event.target.value)} />
      </label>
      {reopening && (
        <label className="filter">
          <span>Lý do</span>
          <input className="input" maxLength={300} placeholder="Ví dụ: bấm nộp nhầm" value={reason} onChange={(event) => setReason(event.target.value)} />
        </label>
      )}
      <div className="form-actions form-actions-end">
        <button type="button" className="btn btn-quiet" onClick={onCancel}>
          Huỷ
        </button>
        <Button type="submit" loading={busy}>
          {reopening ? "Mở lại bài" : "Cộng giờ"}
        </Button>
      </div>
    </form>
  );
}

function Distribution({ rows }: { rows: RosterRow[] }) {
  const scores = rows.filter((row) => row.score10 !== null && row.pending === 0).map((row) => Number(row.score10));
  const buckets = [
    { label: "Dưới 5", count: scores.filter((score) => score < 5).length },
    { label: "5 đến dưới 7", count: scores.filter((score) => score >= 5 && score < 7).length },
    { label: "7 đến dưới 9", count: scores.filter((score) => score >= 7 && score < 9).length },
    { label: "Từ 9", count: scores.filter((score) => score >= 9).length },
  ];
  const max = Math.max(1, ...buckets.map((bucket) => bucket.count));
  return (
    <section className="side-panel" aria-labelledby="pho-diem">
      <h2 id="pho-diem" className="side-panel-title">
        Phổ điểm (thang 10)
      </h2>
      {scores.length === 0 ? (
        <p className="side-panel-empty">Chưa có bài nào chấm xong.</p>
      ) : (
        <ul className="dist">
          {buckets.map((bucket) => (
            <li key={bucket.label}>
              <span>{bucket.label}</span>
              <span className="dist-track">
                <span className="dist-fill" style={{ width: `${(bucket.count / max) * 100}%` }} />
              </span>
              <b>{bucket.count}</b>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}

export default function AssignmentMonitorPage() {
  const { id } = useParams();
  const assignmentId = Number(id);
  const navigate = useNavigate();
  const [params, setParams] = useSearchParams();
  const { data: item, setData: setItem, error, loading, reload: reloadItem } = useLoad(() => assignmentsApi.get(assignmentId), [assignmentId]);
  const { data: rows, error: rowsError, reload: reloadRows, setData: setRows } = useLoad(() => assignmentsApi.roster(assignmentId), [assignmentId]);
  const [events, setEvents] = useState<LiveMessage[]>([]);
  const [filter, setFilter] = useState<Filter>("all");
  const [query, setQuery] = useState("");
  const [dialog, setDialog] = useState<"edit" | "close" | "delete" | null>(null);
  const [helping, setHelping] = useState<RosterRow | null>(null);
  const [collecting, setCollecting] = useState(false);
  const [actionError, setActionError] = useState("");
  const refreshTimer = useRef(0);
  useDocumentTitle(item?.title ?? "Bài giao");

  const refresh = useCallback(() => {
    window.clearTimeout(refreshTimer.current);
    refreshTimer.current = window.setTimeout(async () => {
      try {
        setRows(await assignmentsApi.roster(assignmentId));
        setItem(await assignmentsApi.get(assignmentId));
      } catch {
        // Lần làm mới sau sẽ thử lại.
      }
    }, 700);
  }, [assignmentId, setRows, setItem]);

  const status = useLiveRoom(`assignments/${assignmentId}`, (message) => {
    if (message.type === "event") setEvents((current) => [message, ...current].slice(0, 50));
    refresh();
  });

  useEffect(() => {
    const timer = window.setInterval(() => void reloadRows(), 30000);
    return () => window.clearInterval(timer);
  }, [reloadRows]);

  const visible = useMemo(() => {
    const needle = normalize(query);
    return (rows ?? []).filter((row) => {
      if (needle && !normalize(`${row.full_name} ${row.email} ${row.student_code}`).includes(needle)) return false;
      if (filter === "flagged") return row.event_count > 0;
      if (filter === "pending") return row.pending > 0;
      if (filter === "all") return true;
      return row.status === filter;
    });
  }, [rows, filter, query]);

  if (loading && !item) return <PageLoading />;
  if (error?.status === 404 || !item) return <PageProblem error={error} onRetry={() => void reloadItem()} />;

  const badge = stateBadge(item);
  const counts: Record<Filter, number> = {
    all: rows?.length ?? 0,
    in_progress: rows?.filter((row) => row.status === "in_progress").length ?? 0,
    submitted: rows?.filter((row) => row.status === "submitted").length ?? 0,
    not_started: rows?.filter((row) => row.status === "not_started").length ?? 0,
    flagged: rows?.filter((row) => row.event_count > 0).length ?? 0,
    pending: rows?.filter((row) => row.pending > 0).length ?? 0,
  };
  const filters: { id: Filter; label: string }[] = [
    { id: "all", label: "Tất cả" },
    { id: "in_progress", label: "Đang làm" },
    { id: "submitted", label: "Đã nộp" },
    { id: "not_started", label: "Chưa làm" },
    { id: "flagged", label: "Có cảnh báo" },
    { id: "pending", label: "Chờ duyệt" },
  ];
  // Đáp án đã công bố cho người nộp thì không mở lại bài được nữa.
  const revealed = item.show_result === "after_submit" || (item.show_result === "after_close" && item.state === "closed" && counts.in_progress === 0);
  const firstPending = rows?.find((row) => row.pending > 0 && row.attempt_id);

  return (
    <div className="page page-full">
      <nav className="breadcrumb" aria-label="Vị trí">
        <Link to="/bai-giao">Bài đã giao</Link>
        <span aria-hidden="true">/</span>
        <span aria-current="page">{item.title}</span>
      </nav>

      {params.get("moi") === "1" && (
        <div className="alert alert-success alert-dismissible" role="status">
          <span>
            Đã giao bài cho lớp {item.class_name}. Sinh viên thấy bài trong mục Bài được giao và vào làm từ {dateTime(item.opens_at)}.
          </span>
          <button type="button" className="text-button" onClick={() => setParams({}, { replace: true })}>
            Ẩn
          </button>
        </div>
      )}

      <header className="monitor-head">
        <div>
          <p className="monitor-sub">
            <span className={`status-pill status-${badge.tone}`}>{badge.label}</span>
            <Link to={`/lop-hoc/${item.class_id}`}>{item.class_name}</Link>
            {item.course_name && <span>{item.course_name}</span>}
          </p>
          <h1 className="page-title">{item.title}</h1>
          <p className="page-intro">
            {timeLine(item)}. {item.duration_minutes} phút, {item.question_count} câu, {points(item.total_points)} điểm.
            {item.proctoring ? " Có giám sát." : ""}{" "}
            <Link to={`/de-thi/${item.exam_id}`}>Xem đề</Link>
          </p>
        </div>
        <div className="monitor-actions">
          {(item.state !== "closed" || counts.in_progress + counts.pending > 0) && (
            <span className={`live-dot live-${status}`} role="status">
              <Radio className="ic ic-small" aria-hidden="true" />
              {status === "live" ? "Trực tiếp" : status === "connecting" ? "Đang kết nối" : "Mất kết nối, đang thử lại"}
            </span>
          )}
          <button
            type="button"
            className="btn btn-secondary btn-small"
            onClick={() => void download(`/assignments/${item.id}/export`, `bang-diem-${item.class_name}-${item.id}.xlsx`).catch((caught) => setActionError(errorText(caught)))}
          >
            <Download className="ic" aria-hidden="true" /> Xuất Excel
          </button>
          <button type="button" className="btn btn-secondary btn-small" onClick={() => setDialog("edit")}>
            Cài đặt bài
          </button>
          {(item.state === "open" || (item.state === "closed" && counts.in_progress > 0)) && (
            <button type="button" className="btn btn-quiet btn-small" onClick={() => setDialog("close")}>
              {item.state === "open" ? "Đóng bài sớm" : "Thu bài ngay"}
            </button>
          )}
          {item.started_count === 0 && (
            <button type="button" className="btn btn-quiet btn-small btn-quiet-danger" onClick={() => setDialog("delete")}>
              Xoá
            </button>
          )}
        </div>
      </header>

      {actionError && (
        <div className="alert alert-danger" role="alert">
          {actionError}
        </div>
      )}

      <AssignmentTabs id={item.id} />

      {(item.open_appeals ?? 0) > 0 && (
        <div className="alert alert-dismissible" role="status">
          <span>Có {item.open_appeals} yêu cầu phúc khảo chưa trả lời.</span>
          <Link className="btn btn-secondary btn-small" to={`/phuc-khao?bai=${item.id}`}>
            Xem yêu cầu
          </Link>
        </div>
      )}

      <dl className="stat-tiles">
        <div>
          <dt>Đã nộp</dt>
          <dd>
            {item.submitted_count}
            <small>/{item.student_count}</small>
          </dd>
        </div>
        <div>
          <dt>Đang làm</dt>
          <dd>{counts.in_progress}</dd>
        </div>
        <div>
          <dt>Điểm trung bình</dt>
          <dd>{item.average_score !== null ? points(item.average_score) : "–"}</dd>
        </div>
        <div className={item.pending_review ? "is-attention" : ""}>
          <dt>Câu tự luận chờ duyệt</dt>
          <dd>{item.pending_review}</dd>
          {firstPending && (
            <Link className="stat-link" to={`/bai-lam/${firstPending.attempt_id}`}>
              Duyệt ngay
            </Link>
          )}
        </div>
      </dl>

      <div className="monitor">
        <section className="monitor-main" aria-label="Danh sách sinh viên">
          <div className="roster-tools">
            <label className="roster-search">
              <span className="sr-only">Tìm sinh viên</span>
              <input type="search" className="input" placeholder="Tìm theo tên, mã số hoặc email" value={query} onChange={(event) => setQuery(event.target.value)} />
            </label>
            <div className="chip-row" role="group" aria-label="Lọc sinh viên">
              {filters.map((option) => (
                <button key={option.id} type="button" className="chip" aria-pressed={filter === option.id} onClick={() => setFilter(option.id)}>
                  {option.label}
                  <span className="chip-count">{counts[option.id]}</span>
                </button>
              ))}
            </div>
          </div>
          {rowsError && !rows ? (
            <InlineProblem error={rowsError} onRetry={() => void reloadRows()} />
          ) : !rows ? (
            <PageLoading inline />
          ) : rows.length === 0 ? (
            <EmptyState title="Lớp chưa có sinh viên">Gửi mã lớp để sinh viên tham gia trước giờ thi.</EmptyState>
          ) : (
            <table className="table monitor-table roster-table">
              <thead>
                <tr>
                  <th scope="col">Sinh viên</th>
                  <th scope="col">Tiến độ</th>
                  <th scope="col">Cảnh báo</th>
                  <th scope="col">Điểm</th>
                  <th scope="col">
                    <span className="sr-only">Thao tác</span>
                  </th>
                </tr>
              </thead>
              <tbody>
                {visible.map((row) => (
                  <tr key={row.student_id} className={row.event_count ? "has-flag" : ""}>
                    <td data-label="Sinh viên">
                      <span className="person">
                        <Avatar name={row.full_name} />
                        <span className="person-text">
                          <span className="roster-name">{row.full_name}</span>
                          <span className="roster-email">{row.student_code || shownEmail(row.email)}</span>
                        </span>
                      </span>
                    </td>
                    <td data-label="Tiến độ">
                      <span className={`status-pill status-${row.status === "submitted" ? "done" : row.status === "in_progress" ? "open" : "muted"}`}>
                        {STATUS_LABEL[row.status]}
                      </span>
                      {row.extra_minutes > 0 && <span className="extra-time">+{row.extra_minutes} phút</span>}
                      {row.status !== "not_started" && (
                        <span className="progress-line">
                          <BubbleMeter value={row.answered} total={row.total} max={16} label={`${row.answered}/${row.total} câu`} />
                          {row.answered}/{row.total}
                        </span>
                      )}
                    </td>
                    <td data-label="Cảnh báo">
                      {row.event_count ? (
                        <span className="flag">
                          <AlertTriangle className="ic ic-small" aria-hidden="true" />
                          {row.event_count} lần
                          {row.last_event && <small>{EVENT_LABEL[row.last_event]}</small>}
                        </span>
                      ) : (
                        <span className="muted">Không</span>
                      )}
                    </td>
                    <td data-label="Điểm">
                      {row.score10 !== null ? <b className={row.pending ? "score is-partial" : "score"}>{points(row.score10)}</b> : <span className="muted">–</span>}
                      {row.pending > 0 && <small className="pending-tag">Tạm tính, {row.pending} câu chờ duyệt</small>}
                    </td>
                    <td className="col-action">
                      {row.attempt_id && row.status === "in_progress" && (
                        <button type="button" className="btn btn-quiet btn-small" onClick={() => setHelping(row)}>
                          Cộng giờ<span className="sr-only"> cho {row.full_name}</span>
                        </button>
                      )}
                      {row.attempt_id && row.status === "submitted" && !revealed && (
                        <button type="button" className="btn btn-quiet btn-small" onClick={() => setHelping(row)}>
                          Mở lại<span className="sr-only"> bài của {row.full_name}</span>
                        </button>
                      )}
                      {row.attempt_id && (
                        <Link className="btn btn-secondary btn-small" to={`/bai-lam/${row.attempt_id}`}>
                          {row.pending ? "Chấm bài" : "Xem bài"}
                          <span className="sr-only"> của {row.full_name}</span>
                        </Link>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
          {rows && rows.length > 0 && visible.length === 0 && <p className="roster-empty">Không có sinh viên nào trong mục này.</p>}
        </section>

        <aside className="monitor-side">
          <section className="side-panel" aria-labelledby="canh-bao">
            <h2 id="canh-bao" className="side-panel-title">
              Cảnh báo trong phiên này
            </h2>
            {events.length === 0 ? (
              <p className="side-panel-empty">
                {item.proctoring
                  ? "Các sự kiện rời trang, thoát toàn màn hình hoặc không nhận diện được khuôn mặt được hiển thị tại đây theo thời gian thực."
                  : "Giám sát đang tắt cho bài này. Có thể bật trong mục Cài đặt bài."}
              </p>
            ) : (
              <ol className="event-feed" aria-live="polite">
                {events.map((event, index) => (
                  <li key={`${event.at}-${index}`}>
                    <AlertTriangle className="ic ic-small" aria-hidden="true" />
                    <span>
                      <b>{event.student_name}</b> {event.label ?? EVENT_LABEL[event.kind as EventKind]}
                    </span>
                    <time>{event.at ? new Date(event.at).toLocaleTimeString("vi-VN", { hour: "2-digit", minute: "2-digit", second: "2-digit" }) : ""}</time>
                  </li>
                ))}
              </ol>
            )}
          </section>
          <Distribution rows={rows ?? []} />
        </aside>
      </div>

      <Modal open={helping !== null} title={helping?.status === "submitted" ? "Mở lại bài đã nộp" : "Cộng giờ"} sticky onClose={() => setHelping(null)}>
        {helping && (
          <ExtraTime
            row={helping}
            onCancel={() => setHelping(null)}
            onDone={() => {
              setHelping(null);
              void reloadRows();
              void reloadItem();
            }}
          />
        )}
      </Modal>
      <Modal open={dialog === "edit"} title="Cài đặt bài" sticky onClose={() => setDialog(null)}>
        <EditDialog
          item={item}
          onCancel={() => setDialog(null)}
          onSaved={(next) => {
            setItem(next);
            setDialog(null);
          }}
        />
      </Modal>
      <Confirm
        open={dialog === "close"}
        title={item.state === "open" ? "Đóng bài sớm?" : "Thu bài của người đang làm?"}
        action={item.state === "open" && !collecting ? "Đóng bài" : "Thu bài"}
        busyLabel="Đang đóng"
        onClose={() => setDialog(null)}
        onConfirm={async () => {
          setItem(await assignmentsApi.close(item.id, item.state === "closed" || (collecting && counts.in_progress > 0)));
          setDialog(null);
          void reloadRows();
          void reloadItem();
        }}
      >
        {item.state === "closed" ? (
          <p>{counts.in_progress} sinh viên đang làm sẽ dừng ngay, phần đã làm được nộp và chấm.</p>
        ) : (
          <>
            <p>Sinh viên chưa bắt đầu sẽ không vào làm được nữa.</p>
            {counts.in_progress > 0 && (
              <fieldset className="radio-list">
                <legend>{counts.in_progress} sinh viên đang làm</legend>
                <label>
                  <input type="radio" name="thu-bai" checked={!collecting} onChange={() => setCollecting(false)} />
                  <span>
                    Để họ làm nốt phần giờ còn lại
                    <small>Đáp án chỉ mở khi người cuối cùng đã nộp.</small>
                  </span>
                </label>
                <label>
                  <input type="radio" name="thu-bai" checked={collecting} onChange={() => setCollecting(true)} />
                  <span>
                    Thu bài ngay
                    <small>Phần đã làm được nộp và chấm.</small>
                  </span>
                </label>
              </fieldset>
            )}
          </>
        )}
      </Confirm>
      <Confirm
        open={dialog === "delete"}
        title="Xoá bài giao này?"
        action="Xoá bài giao"
        busyLabel="Đang xoá"
        danger
        onClose={() => setDialog(null)}
        onConfirm={async () => {
          await assignmentsApi.remove(item.id);
          navigate("/bai-giao", { replace: true });
        }}
      >
        Chưa có sinh viên làm bài. Đề thi vẫn được giữ trong mục Đề thi.
      </Confirm>
    </div>
  );
}
