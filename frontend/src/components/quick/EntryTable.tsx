import { useEffect, useMemo, useState } from "react";

import { errorText } from "../../api";
import { LETTERS, points } from "../../lms";
import { quickApi, type QuickEntry, type QuickResult, type QuickTest } from "../../quick";
import { normalize } from "../../text";
import Avatar from "../Avatar";
import { BubbleMeter } from "../Bubbles";
import Confirm from "../Confirm";
import Modal from "../Modal";
import PageLoading from "../PageLoading";
import Figures from "../Figures";
import RichText from "../RichText";

const STATUS: Record<QuickEntry["status"], { label: string; tone: string }> = {
  waiting: { label: "Trong phòng", tone: "info" },
  working: { label: "Đang làm", tone: "open" },
  submitted: { label: "Đã nộp", tone: "done" },
};

/** Bài làm của một học sinh, dùng cho người dạy và cho trang kết quả của học sinh. */
export function AnswerSheet({ result, own = false }: { result: QuickResult; own?: boolean }) {
  return (
    <ol className="review">
      {result.questions.map((question, index) => (
        <li key={question.id} className={question.right ? "review-item is-correct" : "review-item is-wrong"}>
          <p className="review-question">
            <span className="review-badge">{question.right ? "Đúng" : question.choice_ids.length || question.given ? "Sai" : "Bỏ trống"}</span>
            Câu {index + 1}. <RichText text={question.text} />
          </p>
          <Figures images={question.images} label={`câu ${index + 1}`} />
          {question.kind === "short" ? (
            <p className="quick-accepts">
              {own ? "Bạn trả lời" : "Trả lời"}: <b>{question.given || "không có"}</b>
              {!question.right && (
                <>
                  . Đáp án: <b>{question.accepts.join(" hoặc ")}</b>
                </>
              )}
            </p>
          ) : (
            <ol className="q-choices q-choices-review">
              {question.options.map((option, position) => {
                const right = question.answers.includes(option.id);
                const picked = question.choice_ids.includes(option.id);
                return (
                  <li key={option.id} className={right ? "is-correct" : picked ? "is-wrong" : ""}>
                    <span className="q-letter">{LETTERS[position]}</span>
                    <span>
                      <RichText text={option.text} />
                    </span>
                    {picked && <span className="picked-tag">{own ? "Bạn chọn" : "Đã chọn"}</span>}
                  </li>
                );
              })}
            </ol>
          )}
          {question.explanation && (
            <p className="review-explanation">
              <b>Lời giải: </b>
              <RichText text={question.explanation} />
            </p>
          )}
        </li>
      ))}
    </ol>
  );
}

function Sheet({ test, entry }: { test: QuickTest; entry: QuickEntry }) {
  const [result, setResult] = useState<QuickResult | null>(null);
  const [error, setError] = useState("");
  useEffect(() => {
    quickApi
      .entry(test.id, entry.id)
      .then(setResult)
      .catch((caught) => setError(errorText(caught)));
  }, [test.id, entry.id]);
  if (error) return <p className="field-error">{error}</p>;
  return result ? <AnswerSheet result={result} /> : <PageLoading inline />;
}

export default function EntryTable({ test, entries, onChange }: { test: QuickTest; entries: QuickEntry[]; onChange: () => void }) {
  const [query, setQuery] = useState("");
  const [byScore, setByScore] = useState(false);
  const [viewing, setViewing] = useState<QuickEntry | null>(null);
  const [removing, setRemoving] = useState<QuickEntry | null>(null);
  const [error, setError] = useState("");

  // So tên giữ nguyên dấu: "Hà" và "Hạ" là hai người.
  const present = useMemo(() => new Set(entries.map((entry) => entry.name.normalize("NFC").toLowerCase())), [entries]);
  const absent = test.roster.filter((name) => !present.has(name.normalize("NFC").toLowerCase()));
  const needle = normalize(query);
  const rows = entries.filter((entry) => normalize(entry.name).includes(needle));
  if (byScore) rows.sort((a, b) => Number(b.score ?? -1) - Number(a.score ?? -1));

  async function act(change: Promise<unknown>) {
    setError("");
    try {
      await change;
      onChange();
    } catch (caught) {
      setError(errorText(caught));
    }
  }

  return (
    <>
      <div className="roster-tools">
        <label className="roster-search">
          <span className="sr-only">Tìm học sinh</span>
          <input type="search" className="input" placeholder="Tìm theo tên" value={query} onChange={(event) => setQuery(event.target.value)} />
        </label>
        <div className="chip-row" role="group" aria-label="Sắp xếp">
          <button type="button" className="chip" aria-pressed={!byScore} onClick={() => setByScore(false)}>
            Theo tên
          </button>
          <button type="button" className="chip" aria-pressed={byScore} onClick={() => setByScore(true)}>
            Theo điểm
          </button>
        </div>
      </div>
      {error && (
        <div className="alert alert-danger" role="alert">
          {error}
        </div>
      )}
      <table className="table monitor-table quick-table">
        <thead>
          <tr>
            <th scope="col">Học sinh</th>
            <th scope="col">Tiến độ</th>
            <th scope="col">Rời trang</th>
            <th scope="col">Điểm</th>
            <th scope="col">
              <span className="sr-only">Thao tác</span>
            </th>
          </tr>
        </thead>
        <tbody>
          {rows.map((entry) => {
            const idle = test.state === "ended" && entry.status !== "submitted";
            const status = idle ? { label: "Không làm", tone: "muted" } : STATUS[entry.status];
            return (
              <tr key={entry.id}>
                <td data-label="Học sinh">
                  <span className="person">
                    <Avatar name={entry.name} />
                    <span className="person-text">
                      <span className="roster-name">{entry.name}</span>
                      {entry.released && entry.status !== "submitted" && <span className="roster-email">Đang chờ vào lại từ máy khác</span>}
                    </span>
                  </span>
                </td>
                <td data-label="Tiến độ">
                  <span className={`status-pill status-${status.tone}`}>{status.label}</span>
                  {entry.status !== "waiting" && (
                    <span className="progress-line">
                      <BubbleMeter value={entry.answered} total={test.question_count} max={16} label={`${entry.answered}/${test.question_count} câu`} />
                      {entry.answered}/{test.question_count}
                    </span>
                  )}
                </td>
                <td data-label="Rời trang">{entry.leaves ? `${entry.leaves} lần` : <span className="muted">Không</span>}</td>
                <td data-label="Điểm">
                  {entry.score !== null ? <b className="score">{points(entry.score)}</b> : <span className="muted">–</span>}
                  {entry.correct !== null && (
                    <small className="muted">
                      {" "}
                      {entry.correct}/{test.question_count} câu
                    </small>
                  )}
                </td>
                <td className="col-action">
                  {entry.status === "submitted" ? (
                    <>
                      {test.state === "running" && test.show_result !== "all" && (
                        <button type="button" className="btn btn-quiet btn-small" title="Khi học sinh lỡ bấm nộp" onClick={() => void act(quickApi.reopenEntry(test.id, entry.id))}>
                          Cho làm tiếp<span className="sr-only">, {entry.name}</span>
                        </button>
                      )}
                      <button type="button" className="btn btn-secondary btn-small" onClick={() => setViewing(entry)}>
                        Xem bài<span className="sr-only"> của {entry.name}</span>
                      </button>
                    </>
                  ) : (
                    test.state !== "ended" && (
                      <>
                        {!entry.released && (
                          <button type="button" className="btn btn-secondary btn-small" title="Khi học sinh đổi máy hoặc lỡ thoát" onClick={() => void act(quickApi.release(test.id, entry.id))}>
                            Cho vào lại
                          </button>
                        )}
                        <button type="button" className="btn btn-quiet btn-small" onClick={() => setRemoving(entry)}>
                          Mời ra
                        </button>
                      </>
                    )
                  )}
                </td>
              </tr>
            );
          })}
          {!needle &&
            absent.map((name) => (
              <tr key={name} className="is-absent">
                <td data-label="Học sinh">
                  <span className="person">
                    <Avatar name={name} />
                    <span className="person-text">
                      <span className="roster-name">{name}</span>
                    </span>
                  </span>
                </td>
                <td data-label="Tiến độ">
                  <span className="status-pill status-muted">{test.state === "ended" ? "Vắng" : "Chưa vào"}</span>
                </td>
                <td data-label="Rời trang">
                  <span className="muted">–</span>
                </td>
                <td data-label="Điểm">
                  <span className="muted">–</span>
                </td>
                <td />
              </tr>
            ))}
        </tbody>
      </table>

      <Modal open={viewing !== null} title={viewing ? `${viewing.name}: ${points(viewing.score)} điểm` : ""} wide onClose={() => setViewing(null)}>
        {viewing && <Sheet key={viewing.id} test={test} entry={viewing} />}
      </Modal>
      <Confirm
        open={removing !== null}
        title="Mời ra khỏi phòng?"
        action="Mời ra"
        busyLabel="Đang xoá"
        danger
        onConfirm={async () => {
          if (removing) await quickApi.removeEntry(test.id, removing.id);
          setRemoving(null);
          onChange();
        }}
        onClose={() => setRemoving(null)}
      >
        <p>Tên {removing?.name} và phần đã làm sẽ bị xoá. Người này vẫn vào lại được bằng mã phòng.</p>
      </Confirm>
    </>
  );
}
