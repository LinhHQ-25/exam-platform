import { MessageSquareWarning } from "lucide-react";
import { useId, useState, type FormEvent } from "react";

import { errorText } from "../api";
import { appealsApi, dateTime, points, type AppealBrief } from "../lms";
import Button from "./Button";

/** Kết quả một câu: "Điều chỉnh từ 2 thành 2,5 điểm" hoặc "Giữ nguyên 2 điểm". */
export function appealOutcome(appeal: AppealBrief): string {
  if (appeal.new_points === null) return "";
  return Number(appeal.new_points) === Number(appeal.old_points)
    ? `Giữ nguyên ${points(appeal.old_points)} điểm`
    : `Điều chỉnh từ ${points(appeal.old_points)} thành ${points(appeal.new_points)} điểm`;
}

function AppealThread({ appeal, mine }: { appeal: AppealBrief; mine: boolean }) {
  return (
    <>
      <div className="appeal-line">
        <p className="appeal-who">
          <b>{mine ? "Yêu cầu của bạn" : "Lý do của sinh viên"}</b>
          <time dateTime={appeal.created_at}>{dateTime(appeal.created_at)}</time>
        </p>
        <p className="appeal-text">{appeal.reason}</p>
      </div>
      {appeal.status === "resolved" && (
        <div className="appeal-line">
          <p className="appeal-who">
            <b>{mine ? "Giảng viên trả lời" : "Bạn đã trả lời"}</b>
            {appeal.resolved_at && <time dateTime={appeal.resolved_at}>{dateTime(appeal.resolved_at)}</time>}
          </p>
          <p className="appeal-text">{appeal.reply}</p>
          <p className="appeal-outcome">{appealOutcome(appeal)}</p>
        </div>
      )}
    </>
  );
}

/** Phía sinh viên: gửi yêu cầu phúc khảo cho một câu, xem trả lời hoặc rút lại. */
export function AppealRequest({
  attemptId,
  questionId,
  number,
  appeal,
  full,
  onChange,
}: {
  attemptId: number;
  questionId: number;
  number: number;
  appeal: AppealBrief | null;
  full: boolean;
  onChange: (appeal: AppealBrief | null) => void;
}) {
  const id = useId();
  const [open, setOpen] = useState(false);
  const [reason, setReason] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  async function submit(event: FormEvent) {
    event.preventDefault();
    if (reason.trim().length < 10) {
      setError("Nêu rõ lý do, ít nhất 10 ký tự.");
      return;
    }
    setBusy(true);
    setError("");
    try {
      onChange(await appealsApi.create(attemptId, questionId, reason.trim()));
      setOpen(false);
    } catch (caught) {
      setError(errorText(caught, "Không gửi được yêu cầu."));
    } finally {
      setBusy(false);
    }
  }

  async function withdraw() {
    if (!appeal) return;
    setBusy(true);
    setError("");
    try {
      await appealsApi.withdraw(appeal.id);
      setReason(appeal.reason);
      onChange(null);
    } catch (caught) {
      setError(errorText(caught, "Không rút lại được yêu cầu."));
    } finally {
      setBusy(false);
    }
  }

  if (appeal) {
    return (
      <section className="appeal" aria-label={`Phúc khảo câu ${number}`}>
        <p className="appeal-head">
          <MessageSquareWarning className="ic" aria-hidden="true" /> Phúc khảo
          <span className={`status-pill status-${appeal.status === "open" ? "warn" : "open"}`}>
            {appeal.status === "open" ? "Chờ giảng viên trả lời" : "Đã trả lời"}
          </span>
        </p>
        <AppealThread appeal={appeal} mine />
        {error && (
          <div className="alert alert-danger" role="alert">
            {error}
          </div>
        )}
        {appeal.status === "open" && (
          <button type="button" className="text-button" disabled={busy} onClick={() => void withdraw()}>
            Rút lại yêu cầu
          </button>
        )}
      </section>
    );
  }
  if (full) return null;
  if (!open) {
    return (
      <button type="button" className="text-button appeal-open" onClick={() => setOpen(true)}>
        Yêu cầu phúc khảo<span className="sr-only"> câu {number}</span>
      </button>
    );
  }
  return (
    <form className="appeal" onSubmit={submit} noValidate>
      <label className="filter" htmlFor={id}>
        <span>Lý do phúc khảo câu {number}</span>
        <textarea
          id={id}
          className="input textarea"
          rows={3}
          maxLength={2000}
          autoFocus
          value={reason}
          aria-describedby={`${id}-hint`}
          aria-invalid={error ? true : undefined}
          onChange={(event) => setReason(event.target.value)}
        />
      </label>
      <p className="filter-hint" id={`${id}-hint`}>
        Chỉ ra phần bài làm bạn cho rằng chưa được tính điểm. Mỗi câu gửi được một lần.
      </p>
      {error && (
        <div className="alert alert-danger" role="alert">
          {error}
        </div>
      )}
      <div className="form-actions">
        <Button type="submit" className="btn-small" loading={busy}>
          Gửi yêu cầu
        </Button>
        <button type="button" className="btn btn-quiet btn-small" onClick={() => setOpen(false)}>
          Huỷ
        </button>
      </div>
    </form>
  );
}

/** Phía giảng viên: xem lý do, giữ hoặc sửa điểm và trả lời. */
export function AppealResolve({
  appeal,
  current,
  maximum,
  onResolved,
}: {
  appeal: AppealBrief;
  current: string | null;
  maximum: string;
  onResolved: () => Promise<void>;
}) {
  const start = current ?? appeal.old_points;
  const [value, setValue] = useState(points(start));
  const [reply, setReply] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const number = Number(value.replace(",", "."));
  const changed = value.trim() !== "" && Number.isFinite(number) && number !== Number(start);

  async function submit(event: FormEvent) {
    event.preventDefault();
    if (value.trim() === "" || !Number.isFinite(number) || number < 0 || number > Number(maximum)) {
      setError(`Nhập điểm từ 0 đến ${points(maximum)}.`);
      return;
    }
    if (reply.trim().length < 5) {
      setError("Nhập nội dung trả lời cho sinh viên.");
      return;
    }
    setBusy(true);
    setError("");
    try {
      await appealsApi.resolve(appeal.id, Math.round(number * 100) / 100, reply.trim());
      await onResolved();
    } catch (caught) {
      setError(errorText(caught, "Không gửi được trả lời."));
      setBusy(false);
    }
  }

  return (
    <section className="appeal" aria-label="Phúc khảo">
      <p className="appeal-head">
        <MessageSquareWarning className="ic" aria-hidden="true" /> Phúc khảo
        <span className={`status-pill status-${appeal.status === "open" ? "warn" : "open"}`}>
          {appeal.status === "open" ? "Chưa trả lời" : "Đã trả lời"}
        </span>
      </p>
      <AppealThread appeal={appeal} mine={false} />
      {appeal.status === "open" && (
        <form onSubmit={submit} noValidate>
          <div className="grader-form">
            <label className="points-input">
              <span>Điểm</span>
              <input className="input input-small" inputMode="decimal" value={value} onChange={(event) => setValue(event.target.value)} />
              <small>/ {points(maximum)}</small>
            </label>
            <label className="filter grader-feedback">
              <span>Trả lời sinh viên</span>
              <textarea className="input textarea" rows={3} maxLength={2000} value={reply} onChange={(event) => setReply(event.target.value)} />
            </label>
          </div>
          {error && (
            <div className="alert alert-danger" role="alert">
              {error}
            </div>
          )}
          <div className="form-actions">
            <Button type="submit" loading={busy}>
              {changed ? "Đổi điểm và trả lời" : "Giữ điểm và trả lời"}
            </Button>
          </div>
        </form>
      )}
    </section>
  );
}
