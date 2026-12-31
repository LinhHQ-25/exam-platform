import { AlertTriangle, Bot, Camera, Check, X } from "lucide-react";
import { useEffect, useState } from "react";
import { Link, useParams } from "react-router-dom";

import { errorText } from "../api";
import { AppealResolve } from "../components/AppealBox";
import Avatar from "../components/Avatar";
import Button from "../components/Button";
import PageLoading from "../components/PageLoading";
import { PhotoReader } from "../components/PhotoViewer";
import {
  assignmentsApi,
  attemptsApi,
  dateTime,
  documentsApi,
  EVENT_LABEL,
  LETTERS,
  NEUTRAL_EVENTS,
  photosApi,
  points,
  type AttemptReview,
  type HistoryEntry,
  type ReviewAnswer,
} from "../lms";
import { useDocumentTitle } from "../useDocumentTitle";
import { useHashTarget } from "../useHashTarget";
import { useLoad } from "../useLoad";
import RichText from "../components/RichText";
import Figures from "../components/Figures";
import PageProblem from "../components/PageProblem";
import { shownEmail } from "../api";

const STATUS: Record<ReviewAnswer["grade_status"], { label: string; tone: string }> = {
  auto: { label: "Chấm tự động", tone: "muted" },
  waiting_ai: { label: "AI đang chấm", tone: "info" },
  needs_review: { label: "Chờ duyệt", tone: "warn" },
  reviewed: { label: "Đã duyệt", tone: "done" },
};

function EssayGrader({
  attemptId,
  answer,
  aiEnabled,
  onChange,
}: {
  attemptId: number;
  answer: ReviewAnswer;
  aiEnabled: boolean;
  onChange: (review: AttemptReview) => void;
}) {
  const initial = answer.earned ?? answer.ai_points;
  const [value, setValue] = useState(initial !== null ? String(Number(initial)) : "");
  const [feedback, setFeedback] = useState(answer.feedback || answer.ai_feedback);
  const [busy, setBusy] = useState<"save" | "ai" | null>(null);
  const [error, setError] = useState("");

  async function save() {
    const number = Number(value.replace(",", "."));
    if (!Number.isFinite(number) || number < 0 || number > Number(answer.points)) {
      setError(`Nhập điểm từ 0 đến ${points(answer.points)}.`);
      return;
    }
    setBusy("save");
    setError("");
    try {
      onChange(await attemptsApi.grade(attemptId, answer.question_id, Math.round(number * 100) / 100, feedback));
    } catch (caught) {
      setError(errorText(caught, "Không lưu được điểm."));
    } finally {
      setBusy(null);
    }
  }

  return (
    <div className="grader">
      {answer.grade_status === "waiting_ai" && (
        <p className="ai-box ai-box-wait">
          <Bot className="ic" aria-hidden="true" /> AI đang chấm câu này, kết quả sẽ hiển thị sau ít giây. Giảng viên vẫn có thể chấm trực tiếp.
        </p>
      )}
      {answer.ai_error && (
        <p className="ai-box ai-box-error">
          <AlertTriangle className="ic" aria-hidden="true" /> AI chưa chấm được: {answer.ai_error}. Hãy chấm tay câu này.
        </p>
      )}
      {answer.ai_points !== null && (
        <div className="ai-box">
          <p className="ai-box-head">
            <Bot className="ic" aria-hidden="true" /> AI gợi ý <b>{points(answer.ai_points)}</b>/{points(answer.points)} điểm
          </p>
          <p className="ai-feedback">{answer.ai_feedback}</p>
        </div>
      )}
      <div className="grader-form">
        <label className="points-input">
          <span>Điểm</span>
          <input
            className="input input-small"
            inputMode="decimal"
            value={value}
            aria-describedby={`max-${answer.question_id}`}
            onChange={(event) => setValue(event.target.value)}
          />
          <small id={`max-${answer.question_id}`}>/ {points(answer.points)}</small>
        </label>
        <label className="filter grader-feedback">
          <span>Nhận xét gửi sinh viên</span>
          <textarea className="input textarea" rows={3} value={feedback} maxLength={5000} onChange={(event) => setFeedback(event.target.value)} />
        </label>
      </div>
      {error && (
        <div className="alert alert-danger" role="alert">
          {error}
        </div>
      )}
      <div className="form-actions">
        <Button type="button" loading={busy === "save"} disabled={busy !== null} onClick={() => void save()}>
          {answer.grade_status === "reviewed" ? "Cập nhật điểm" : answer.ai_points !== null ? "Duyệt điểm" : "Lưu điểm"}
        </Button>
        {aiEnabled && (
        <Button
          type="button"
          variant="quiet"
          loading={busy === "ai"}
          disabled={busy !== null}
          onClick={async () => {
            setBusy("ai");
            setError("");
            try {
              onChange(await attemptsApi.regrade(attemptId, answer.question_id));
            } catch (caught) {
              setError(errorText(caught, "Không gửi được cho AI."));
            } finally {
              setBusy(null);
            }
          }}
        >
          Chấm lại bằng AI
        </Button>
        )}
      </div>
    </div>
  );
}

function historyText(entry: HistoryEntry): string {
  const { position, old, new: next } = entry.detail;
  const change = old === null || old === undefined ? `${points(next)} điểm` : `${points(old)} → ${points(next)} điểm`;
  if (entry.action === "attempt_extended") return `Cộng thêm ${entry.detail.minutes} phút`;
  if (entry.action === "attempt_reopened") return `Mở lại bài, làm thêm ${entry.detail.minutes} phút. Lý do: ${entry.detail.reason}`;
  if (entry.action === "ai_requested") return `Câu ${position}: gửi AI chấm lại`;
  if (entry.action === "appeal_resolved") return `Câu ${position}: trả lời phúc khảo, ${Number(old) === Number(next) ? `giữ ${points(next)} điểm` : change}`;
  return `Câu ${position}: ${change}`;
}

function AnswerBlock({
  attemptId,
  answer,
  aiEnabled,
  onChange,
}: {
  attemptId: number;
  answer: ReviewAnswer;
  aiEnabled: boolean;
  onChange: (review: AttemptReview) => void;
}) {
  const status = STATUS[answer.grade_status];
  const done = answer.text.trim() !== "" || answer.photos.length > 0;
  const full = answer.earned !== null && Number(answer.earned) === Number(answer.points);
  return (
    <li className={`review-block review-${answer.kind}`} id={`cau-${answer.position}`}>
      <div className="review-block-head">
        <span className="review-block-number">Câu {answer.position}</span>
        {answer.kind === "essay" && <span className={`status-pill status-${status.tone}`}>{status.label}</span>}
        <span className={full ? "review-points is-full" : "review-points"}>
          {answer.earned !== null ? points(answer.earned) : "?"}/{points(answer.points)}
        </span>
      </div>
      <p className="q-content">
        <RichText text={answer.content} />
      </p>
      <Figures images={answer.images} label={`câu ${answer.position}`} />
      {answer.kind === "essay" ? (
        <div className={answer.photos.length ? "essay-grade has-photos" : "essay-grade"}>
          {answer.photos.length > 0 && <PhotoReader photos={answer.photos} url={(photoId) => photosApi.url(attemptId, photoId)} />}
          <div className="essay-side">
          {(answer.text.trim() || !done) && (
            <div className="essay-answer">
              <p className="essay-label">{answer.photos.length ? "Phần gõ thêm" : "Bài làm của sinh viên"}</p>
              {done ? <p className="essay-text">{answer.text}</p> : <p className="muted">Bỏ trống.</p>}
            </div>
          )}
          {answer.transcript && (
            <details className="rubric" open={answer.grade_status === "needs_review"}>
              <summary>AI đọc được từ ảnh</summary>
              <p className="essay-text">
                <RichText text={answer.transcript} />
              </p>
              <p className="filter-hint">AI có thể đọc nhầm chữ viết tay. Đối chiếu với ảnh trước khi duyệt điểm.</p>
            </details>
          )}
          {(answer.rubric || answer.explanation) && (
            <details className="rubric" open={answer.photos.length > 0}>
              <summary>Barem và đáp án gợi ý</summary>
              {answer.rubric && (
                <p>
                  <b>Barem: </b>
                  {answer.rubric}
                </p>
              )}
              {answer.explanation && (
                <p>
                  <b>Đáp án gợi ý: </b>
                  <RichText text={answer.explanation} />
                </p>
              )}
            </details>
          )}
          {done && answer.appeal?.status !== "open" && <EssayGrader key={`${answer.grade_status}-${answer.ai_points}-${answer.earned}`} attemptId={attemptId} answer={answer} aiEnabled={aiEnabled} onChange={onChange} />}
          </div>
        </div>
      ) : (
        <ol className="q-choices q-choices-review">
          {answer.choices.map((choice, index) => {
            const picked = answer.choice_ids.includes(choice.id);
            return (
              <li key={choice.id} className={[choice.is_correct ? "is-correct" : "", picked ? "is-picked" : "", picked && !choice.is_correct ? "is-wrong" : ""].join(" ")}>
                <span className="q-letter">{LETTERS[index]}</span>
                <span>
                  <RichText text={choice.content} />
                </span>
                {picked && (
                  <span className="picked-tag">
                    {choice.is_correct ? <Check className="ic ic-small" aria-hidden="true" /> : <X className="ic ic-small" aria-hidden="true" />}
                    Sinh viên chọn
                  </span>
                )}
              </li>
            );
          })}
          {answer.choice_ids.length === 0 && <li className="muted">Sinh viên bỏ trống câu này.</li>}
        </ol>
      )}
      {answer.appeal && (
        <AppealResolve
          key={answer.appeal.status}
          appeal={answer.appeal}
          current={answer.earned}
          maximum={answer.points}
          onResolved={async () => onChange(await attemptsApi.review(attemptId))}
        />
      )}
    </li>
  );
}

export default function AttemptReviewPage() {
  const { id } = useParams();
  const attemptId = Number(id);
  const { data, setData, error, loading, reload } = useLoad(() => attemptsApi.review(attemptId), [attemptId]);
  const { data: ai } = useLoad(() => documentsApi.aiStatus());
  const [view, setView] = useState<"essay" | "all" | null>(null);
  const waiting = data?.answers.some((answer) => answer.grade_status === "waiting_ai") ?? false;

  useEffect(() => {
    if (!waiting) return;
    const timer = window.setInterval(async () => {
      try {
        setData(await attemptsApi.review(attemptId));
      } catch {
        // Thử lại ở lần sau.
      }
    }, 4000);
    return () => window.clearInterval(timer);
  }, [waiting, attemptId, setData]);
  const { data: roster } = useLoad(
    () => (data ? assignmentsApi.roster(data.assignment_id) : Promise.resolve([])),
    [data?.assignment_id],
  );
  const { data: history } = useLoad(() => attemptsApi.history(attemptId), [attemptId, data]);
  useHashTarget(data !== null);
  useDocumentTitle(data ? `Bài làm của ${data.student_name}` : "Bài làm");
  if (loading && !data) return <PageLoading />;
  if (error?.status === 404 || !data) return <PageProblem error={error} onRetry={() => void reload()} />;

  const pending = data.answers.filter((answer) => answer.grade_status === "needs_review" || answer.grade_status === "waiting_ai").length;
  const others = (roster ?? []).filter((row) => row.attempt_id && row.attempt_id !== attemptId);
  const nextPending = others.find((row) => row.pending > 0);
  const inClass = (roster ?? []).filter((row) => row.attempt_id);
  const here = inClass.findIndex((row) => row.attempt_id === attemptId);
  const essays = data.answers.filter((answer) => answer.kind === "essay");
  // Còn câu chờ duyệt thì chỉ hiện phần phải chấm; câu trắc nghiệm máy đã chấm xong.
  const essayOnly = view === null ? pending > 0 && !window.location.hash : view === "essay";
  const shown = essayOnly ? essays : data.answers;
  // Cột bên chỉ hiện khi có thứ để xem; không thì phần chấm dùng hết bề ngang.
  const hasSide = !essayOnly || data.events.length > 0 || (history?.length ?? 0) > 0;
  const neighbours = here >= 0 && inClass.length > 1 && (
    <>
      {inClass[here - 1] && (
        <Link className="btn btn-secondary" to={`/bai-lam/${inClass[here - 1].attempt_id}`}>
          Bài trước
        </Link>
      )}
      {inClass[here + 1] && (
        <Link className="btn btn-secondary" to={`/bai-lam/${inClass[here + 1].attempt_id}`}>
          Bài sau
        </Link>
      )}
    </>
  );

  return (
    <div className="page page-wide">
      <nav className="breadcrumb" aria-label="Vị trí">
        <Link to="/bai-giao">Bài đã giao</Link>
        <span aria-hidden="true">/</span>
        <Link to={`/bai-giao/${data.assignment_id}`}>{data.assignment_title}</Link>
        <span aria-hidden="true">/</span>
        <span aria-current="page">{data.student_name}</span>
      </nav>

      <header className="attempt-head">
        <div className="person person-large">
          <Avatar name={data.student_name} size={48} />
          <div>
          <h1 className="page-title">{data.student_name}</h1>
          <p className="page-intro">
            {data.student_code || shownEmail(data.student_email)}, lớp {data.class_name}. {data.submitted_at ? `Nộp ${dateTime(data.submitted_at)}` : "Đang làm"}
            {data.auto_submitted ? " (hệ thống tự thu)" : ""}.
          </p>
          </div>
        </div>
        <div className="attempt-score">
          <span className="attempt-score-value">{data.score !== null ? points(data.score) : "–"}</span>
          <span>/ {points(data.total_points)} điểm</span>
          {pending > 0 && <small className="pending-tag">{pending} câu chờ duyệt</small>}
        </div>
        {neighbours && (
          <nav className="next-student is-top" aria-label="Bài khác trong lớp">
            {neighbours}
          </nav>
        )}
      </header>

      {nextPending && pending === 0 && (
        <div className="alert alert-success alert-dismissible" role="status">
          <span>Đã duyệt xong bài này.</span>
          <Link className="btn btn-primary btn-small" to={`/bai-lam/${nextPending.attempt_id}`}>
            Bài tiếp theo: {nextPending.full_name}
          </Link>
        </div>
      )}

      {essays.length > 0 && essays.length < data.answers.length && (
        <div className="chip-row" role="group" aria-label="Phần bài làm">
          <button type="button" className="chip" aria-pressed={essayOnly} onClick={() => setView("essay")}>
            Câu tự luận ({essays.length})
          </button>
          <button type="button" className="chip" aria-pressed={!essayOnly} onClick={() => setView("all")}>
            Tất cả câu ({data.answers.length})
          </button>
        </div>
      )}

      <div className={hasSide ? "attempt-layout" : "attempt-layout is-alone"}>
        <ol className="review-blocks">
          {shown.map((answer) => (
            <AnswerBlock key={answer.question_id} attemptId={attemptId} answer={answer} aiEnabled={ai?.enabled ?? false} onChange={setData} />
          ))}
        </ol>
        <aside className="attempt-side">
          {!essayOnly && (
            <section className="side-panel" aria-labelledby="muc-luc">
              <h2 id="muc-luc" className="side-panel-title">
                Các câu
              </h2>
              <ol className="jump-grid">
                {data.answers.map((answer) => (
                  <li key={answer.question_id}>
                    <a
                      href={`#cau-${answer.position}`}
                      className={`jump jump-${answer.grade_status === "needs_review" || answer.grade_status === "waiting_ai" ? "pending" : answer.earned !== null && Number(answer.earned) === Number(answer.points) ? "full" : answer.earned !== null && Number(answer.earned) > 0 ? "part" : "zero"}`}
                      aria-label={`Câu ${answer.position}`}
                    >
                      {answer.position}
                    </a>
                  </li>
                ))}
              </ol>
            </section>
          )}
          {data.events.length > 0 && (
            <section className="side-panel" aria-labelledby="nhat-ky">
            <h2 id="nhat-ky" className="side-panel-title">
              Nhật ký giám sát
            </h2>
              <ol className="event-feed">
                {data.events.map((event, index) => (
                  <li key={index}>
                    {NEUTRAL_EVENTS.has(event.kind) ? <Camera className="ic ic-small ic-quiet" aria-hidden="true" /> : <AlertTriangle className="ic ic-small" aria-hidden="true" />}
                    <span>
                      {EVENT_LABEL[event.kind]}
                      {event.detail ? `: ${event.detail}` : ""}
                    </span>
                    <time>{new Date(event.at).toLocaleTimeString("vi-VN")}</time>
                  </li>
                ))}
              </ol>
            </section>
          )}
          {history && history.length > 0 && (
            <section className="side-panel" aria-labelledby="lich-su">
              <h2 id="lich-su" className="side-panel-title">
                Lịch sử bài làm
              </h2>
              <ol className="history">
                {history.map((entry, index) => (
                  <li key={index}>
                    <span>{historyText(entry)}</span>
                    <small>
                      {entry.actor}, {dateTime(entry.at)}
                    </small>
                  </li>
                ))}
              </ol>
            </section>
          )}
          {neighbours && (
            <nav className="next-student is-end" aria-label="Bài khác trong lớp, cuối trang">
              {neighbours}
            </nav>
          )}
        </aside>
      </div>
    </div>
  );
}
