import { useState, type FormEvent } from "react";

import { errorText } from "../api";
import { integrityApi, type SimilarPair, type Verdict } from "../lms";
import Button from "./Button";

const LABEL: Record<Verdict, string> = { cleared: "Không có vấn đề", confirmed: "Có gian lận" };

export function VerdictPill({ verdict }: { verdict: Verdict }) {
  return <span className={`status-pill ${verdict === "cleared" ? "status-open" : "status-done"}`}>{LABEL[verdict]}</span>;
}

/** Giảng viên ghi kết luận sau khi xem bài. Chỉ để lưu lại, không đụng tới điểm. */
export default function VerdictForm({
  assignmentId,
  firstId,
  secondId,
  current,
  onSaved,
}: {
  assignmentId: number;
  firstId: number;
  secondId: number | null;
  current: SimilarPair["review"];
  onSaved: () => void;
}) {
  const [verdict, setVerdict] = useState<Verdict | null>(current?.verdict ?? null);
  const [note, setNote] = useState(current?.note ?? "");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  async function save(value: Verdict | null) {
    setBusy(true);
    setError("");
    try {
      await integrityApi.review(assignmentId, { first_id: firstId, second_id: secondId, verdict: value, note: value ? note.trim() : "" });
      onSaved();
    } catch (caught) {
      setError(errorText(caught, "Chưa lưu được kết luận. Thử lại."));
    } finally {
      setBusy(false);
    }
  }

  function submit(event: FormEvent) {
    event.preventDefault();
    if (!verdict) setError("Chọn một kết luận trước khi lưu.");
    else void save(verdict);
  }

  return (
    <form className="verdict" onSubmit={submit}>
      <fieldset>
        <legend className="field-label">Kết luận của bạn</legend>
        <div className="verdict-options">
          {(Object.keys(LABEL) as Verdict[]).map((value) => (
            <label key={value} className="verdict-option">
              <input type="radio" name={`ket-luan-${firstId}-${secondId}`} checked={verdict === value} onChange={() => setVerdict(value)} />
              <span>{LABEL[value]}</span>
            </label>
          ))}
        </div>
      </fieldset>
      <label className="filter">
        <span>Ghi chú (chỉ bạn thấy)</span>
        <textarea className="input textarea" rows={2} maxLength={1000} value={note} onChange={(event) => setNote(event.target.value)} />
      </label>
      {error && (
        <p className="field-error" role="alert">
          {error}
        </p>
      )}
      <div className="form-actions">
        <Button type="submit" loading={busy}>
          Lưu kết luận
        </Button>
        {current && (
          <button type="button" className="btn btn-quiet" disabled={busy} onClick={() => void save(null)}>
            Bỏ kết luận
          </button>
        )}
        <span className="muted">Điểm của sinh viên không thay đổi.</span>
      </div>
    </form>
  );
}
