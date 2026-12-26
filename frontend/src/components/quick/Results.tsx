import { Copy, Download } from "lucide-react";
import { useState } from "react";
import { useNavigate } from "react-router-dom";

import { download, errorText } from "../../api";
import { LETTERS, points } from "../../lms";
import { quickApi, type QuickEntry, type QuickQuestion, type QuickStats, type QuickTest } from "../../quick";
import Button from "../Button";
import CopyButton from "../CopyButton";
import Modal from "../Modal";
import EntryTable from "./EntryTable";
import RichText from "../RichText";

/** Bảng điểm dạng chữ để dán vào nhóm Zalo của lớp. */
function scoreText(test: QuickTest, entries: QuickEntry[]): string {
  const done = entries.filter((entry) => entry.score !== null).sort((a, b) => Number(b.score) - Number(a.score));
  return [test.title, ...done.map((entry, index) => `${index + 1}. ${entry.name}: ${points(entry.score)}`)].join("\n");
}

function Histogram({ stats }: { stats: QuickStats }) {
  const top = Math.max(1, ...stats.histogram);
  return (
    <figure className="quick-histogram">
      <figcaption>Phổ điểm</figcaption>
      <ol>
        {stats.histogram.map((count, index) => (
          <li key={index} title={`${index} đến ${index === 9 ? "10" : `dưới ${index + 1}`}: ${count} bài`}>
            <span>{count || ""}</span>
            <i className={index >= 5 ? "is-pass" : undefined} style={{ height: `${(count / top) * 100}%` }} />
            <small>{index === 9 ? "9–10" : index}</small>
          </li>
        ))}
      </ol>
    </figure>
  );
}

function KeyDialog({ test, question, onDone, onClose }: { test: QuickTest; question: QuickQuestion; onDone: (test: QuickTest) => void; onClose: () => void }) {
  const [answers, setAnswers] = useState(question.answers);
  const [accepts, setAccepts] = useState(question.accepts.join(" | "));
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  async function save() {
    setBusy(true);
    setError("");
    try {
      onDone(await quickApi.fixKey(test.id, question.id, { answers, accepts: accepts.split("|").map((part) => part.trim()).filter(Boolean) }));
    } catch (caught) {
      setError(errorText(caught));
      setBusy(false);
    }
  }

  return (
    <>
      <div className="confirm-body">
        <p>
          <RichText text={question.text} />
        </p>
        {question.kind === "short" ? (
          <label className="filter">
            <span>Đáp án đúng, nhiều cách viết ngăn bằng dấu |</span>
            <input className="input" value={accepts} onChange={(event) => setAccepts(event.target.value)} />
          </label>
        ) : (
          <ol className="quick-options">
            {question.options.map((option, index) => {
              const at = index + 1;
              const on = answers.includes(at);
              return (
                <li key={at}>
                  <button
                    type="button"
                    className={on ? "quick-letter is-right" : "quick-letter"}
                    aria-pressed={on}
                    onClick={() => setAnswers(question.kind === "single" ? [at] : on ? answers.filter((other) => other !== at) : [...answers, at].sort())}
                  >
                    {LETTERS[index]}
                  </button>
                  <span>
                    <RichText text={option} />
                  </span>
                </li>
              );
            })}
          </ol>
        )}
        <p className="filter-hint">Mọi bài đã nộp được chấm lại ngay theo đáp án mới.</p>
        {error && <p className="field-error">{error}</p>}
      </div>
      <div className="form-actions form-actions-end">
        <button type="button" className="btn btn-quiet" onClick={onClose}>
          Huỷ
        </button>
        <Button type="button" loading={busy} onClick={() => void save()}>
          Lưu và chấm lại
        </Button>
      </div>
    </>
  );
}

export function QuestionAnalysis({ test, stats, onChange }: { test: QuickTest; stats: QuickStats; onChange: (test: QuickTest) => void }) {
  const [fixing, setFixing] = useState<QuickQuestion | null>(null);
  const rows = test.questions.map((question) => ({ question, stat: stats.questions.find((item) => item.id === question.id) }));
  return (
    <>
      <ol className="quick-analysis">
        {rows.map(({ question, stat }) => {
          const share = stat && stats.submitted ? Math.round((stat.right / stats.submitted) * 100) : 0;
          return (
            <li key={question.id} className={share < 40 && stats.submitted ? "is-hard" : undefined}>
              <div className="quick-analysis-head">
                <p>
                  <b>Câu {question.id}.</b> <RichText text={question.text} />
                </p>
                <span className="quick-share">
                  <b>{share}%</b> làm đúng
                </span>
              </div>
              {question.kind === "short" ? (
                <p className="quick-accepts">
                  Đáp án: <b>{question.accepts.join(" hoặc ")}</b>
                  {stat && `. ${stat.right} đúng, ${stat.wrong} sai, ${stat.blank} bỏ trống.`}
                </p>
              ) : (
                <ul className="quick-picks">
                  {question.options.map((option, index) => {
                    const count = stat?.picks[index] ?? 0;
                    const right = question.answers.includes(index + 1);
                    return (
                      <li key={index} className={right ? "is-right" : undefined}>
                        <span className="q-letter">{LETTERS[index]}</span>
                        <span className="quick-pick-text">
                          <RichText text={option} />
                        </span>
                        <span className="quick-pick-bar" aria-hidden="true">
                          <i style={{ width: `${stats.submitted ? (count / stats.submitted) * 100 : 0}%` }} />
                        </span>
                        <span className="quick-pick-count">{count}</span>
                      </li>
                    );
                  })}
                </ul>
              )}
              <button type="button" className="text-button" onClick={() => setFixing(question)}>
                Sửa đáp án
              </button>
            </li>
          );
        })}
      </ol>
      <Modal open={fixing !== null} title={fixing ? `Sửa đáp án câu ${fixing.id}` : ""} sticky onClose={() => setFixing(null)}>
        {fixing && (
          <KeyDialog
            test={test}
            question={fixing}
            onClose={() => setFixing(null)}
            onDone={(next) => {
              setFixing(null);
              onChange(next);
            }}
          />
        )}
      </Modal>
    </>
  );
}

export default function Results({
  test,
  entries,
  stats,
  onChange,
  onEntries,
}: {
  test: QuickTest;
  entries: QuickEntry[];
  stats: QuickStats;
  onChange: (test: QuickTest) => void;
  onEntries: () => void;
}) {
  const navigate = useNavigate();
  const [tab, setTab] = useState<"scores" | "questions">("scores");
  const [error, setError] = useState("");
  const [copying, setCopying] = useState(false);

  async function again() {
    setCopying(true);
    try {
      const copy = await quickApi.copy(test.id);
      navigate(`/kiem-tra-nhanh/${copy.id}`);
    } catch (caught) {
      setError(errorText(caught));
    } finally {
      setCopying(false);
    }
  }

  return (
    <>
      {error && (
        <div className="alert alert-danger" role="alert">
          {error}
        </div>
      )}
      <div className="quick-summary">
        <dl className="stat-tiles">
          <div>
            <dt>Đã nộp</dt>
            <dd>
              {stats.submitted}
              {test.roster.length > 0 && <small>/{test.roster.length}</small>}
            </dd>
          </div>
          <div>
            <dt>Trung bình</dt>
            <dd>{stats.average !== null ? points(stats.average) : "–"}</dd>
          </div>
          <div>
            <dt>Cao nhất</dt>
            <dd>{stats.highest !== null ? points(stats.highest) : "–"}</dd>
          </div>
          <div>
            <dt>Thấp nhất</dt>
            <dd>{stats.lowest !== null ? points(stats.lowest) : "–"}</dd>
          </div>
        </dl>
        <Histogram stats={stats} />
      </div>
      <div className="quick-result-tools">
        <div className="chip-row" role="group" aria-label="Phần kết quả">
          <button type="button" className="chip" aria-pressed={tab === "scores"} onClick={() => setTab("scores")}>
            Bảng điểm
          </button>
          <button type="button" className="chip" aria-pressed={tab === "questions"} onClick={() => setTab("questions")}>
            Theo từng câu
          </button>
        </div>
        <div className="monitor-actions">
          <CopyButton text={scoreText(test, entries)} label="Sao chép bảng điểm" />
          <button
            type="button"
            className="btn btn-secondary btn-small"
            onClick={() => void download(`/quick-tests/${test.id}/export`, `bang-diem-${test.code}.xlsx`).catch((caught) => setError(errorText(caught)))}
          >
            <Download className="ic" aria-hidden="true" /> Xuất Excel
          </button>
          {test.state === "ended" && (
            <Button type="button" variant="secondary" className="btn-small" loading={copying} onClick={() => void again()}>
              <Copy className="ic" aria-hidden="true" /> Dùng lại đề này
            </Button>
          )}
        </div>
      </div>
      {tab === "scores" ? <EntryTable test={test} entries={entries} onChange={onEntries} /> : <QuestionAnalysis test={test} stats={stats} onChange={onChange} />}
    </>
  );
}
