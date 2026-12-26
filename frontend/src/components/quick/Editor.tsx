import { ClipboardPaste, Plus, Trash2 } from "lucide-react";
import { useCallback, useEffect, useRef, useState } from "react";

import { errorText } from "../../api";
import { QUICK_SHOW_LABEL, quickApi, type QuickMode, type QuickShow, type QuickTest } from "../../quick";
import Button from "../Button";
import Modal from "../Modal";
import { blankQuestion, draftOf, inputOf, rosterNames, unfinished, withKey, type Draft, type DraftQuestion } from "./draft";
import PastePanel from "./PastePanel";
import QuestionCard from "./QuestionCard";

const MODES: { id: QuickMode; label: string; text: string }[] = [
  { id: "together", label: "Cùng lúc", text: "Học sinh vào phòng chờ, bạn bấm bắt đầu, cả nhóm chung một đồng hồ." },
  { id: "anytime", label: "Làm tự do", text: "Gửi mã là làm được ngay, ai vào thì đồng hồ của người đó chạy." },
];
const MINUTES = [10, 15, 45, 60];

export default function Editor({
  test,
  onSaved,
  onOpened,
  onRemove,
}: {
  test: QuickTest | null;
  onSaved: (test: QuickTest) => void;
  onOpened: (test: QuickTest) => void;
  onRemove?: () => void;
}) {
  const [draft, setDraft] = useState<Draft>(() => draftOf(test));
  const [editing, setEditing] = useState<number | null>(null);
  const [pasting, setPasting] = useState(false);
  const [state, setState] = useState<"idle" | "waiting" | "saving" | "saved" | "failed">(test ? "saved" : "idle");
  const [error, setError] = useState("");
  const [opening, setOpening] = useState(false);
  const id = useRef(test?.id ?? null);
  const latest = useRef(draft);
  const dirty = useRef(false);
  const saving = useRef<Promise<void> | null>(null);
  latest.current = draft;

  /** Lưu tới khi bản trên máy chủ trùng với bản đang thấy. Mỗi lúc chỉ có một lượt lưu nên không ghi đè lẫn nhau. */
  const save = useCallback((): Promise<void> => {
    saving.current ??= (async () => {
      try {
        while (dirty.current) {
          dirty.current = false;
          setState("saving");
          const input = inputOf(latest.current);
          const saved = id.current === null ? await quickApi.create(input) : await quickApi.update(id.current, input);
          id.current = saved.id;
          onSaved(saved);
        }
        setState("saved");
        setError("");
      } catch (caught) {
        dirty.current = true;
        setState("failed");
        setError(errorText(caught, "Chưa lưu được. Kiểm tra mạng rồi thử lại."));
        throw caught;
      } finally {
        saving.current = null;
      }
    })();
    return saving.current;
  }, [onSaved]);

  function change(next: Partial<Draft>) {
    dirty.current = true;
    setState("waiting");
    setDraft((current) => ({ ...current, ...next }));
  }

  useEffect(() => {
    if (!dirty.current) return;
    const timer = window.setTimeout(() => void save().catch(() => undefined), 700);
    return () => window.clearTimeout(timer);
  }, [draft, save]);

  useEffect(() => {
    // Rời trang khi còn thay đổi chưa gửi thì gửi nốt.
    const flush = () => dirty.current && void save().catch(() => undefined);
    const warn = (event: BeforeUnloadEvent) => {
      if (dirty.current || saving.current) event.preventDefault();
    };
    window.addEventListener("beforeunload", warn);
    return () => {
      window.removeEventListener("beforeunload", warn);
      flush();
    };
  }, [save]);

  const setQuestion = (question: DraftQuestion) => change({ questions: draft.questions.map((other) => (other.key === question.key ? question : other)) });

  function addBlank() {
    const question = blankQuestion();
    change({ questions: [...draft.questions, question] });
    setEditing(question.key);
    requestAnimationFrame(() => document.getElementById(`cau-${question.key}`)?.scrollIntoView({ block: "center", behavior: "smooth" }));
  }

  function move(index: number, step: 1 | -1) {
    const questions = [...draft.questions];
    [questions[index], questions[index + step]] = [questions[index + step], questions[index]];
    change({ questions });
  }

  const todo = unfinished(draft);
  const names = rosterNames(draft.roster);

  async function openRoom() {
    if (todo.length) {
      setEditing(todo[0].key);
      document.getElementById(`cau-${todo[0].key}`)?.scrollIntoView({ block: "center", behavior: "smooth" });
      return;
    }
    setOpening(true);
    setError("");
    try {
      if (id.current === null) dirty.current = true;
      await save();
      onOpened(await quickApi.open(id.current!));
    } catch (caught) {
      setError(errorText(caught, "Chưa mở được phòng. Thử lại."));
      setOpening(false);
    }
  }

  const add = (questions: Parameters<typeof withKey>[0][]) => {
    change({ questions: [...draft.questions, ...questions.map(withKey)] });
    setPasting(false);
  };

  return (
    <div className="quick-edit">
      <div className="quick-edit-main">
        <div className="quick-title">
          <label className="sr-only" htmlFor="ten-bai">
            Tên bài kiểm tra
          </label>
          <input
            id="ten-bai"
            className="quick-title-input"
            placeholder="Tên bài kiểm tra"
            maxLength={200}
            value={draft.title}
            onChange={(event) => change({ title: event.target.value })}
          />
          <span className={`quick-saved is-${state}`} role="status">
            {state === "saved" ? "Đã lưu" : state === "failed" ? "Chưa lưu được" : state === "idle" ? "" : "Đang lưu"}
          </span>
        </div>
        {error && (
          <div className="alert alert-danger" role="alert">
            {error}
          </div>
        )}
        {draft.questions.length === 0 ? (
          <section className="panel" aria-label="Thêm câu hỏi">
            <PastePanel onAdd={add} />
            <p className="paste-or">
              Chưa có đề sẵn?{" "}
              <button type="button" className="text-button" onClick={addBlank}>
                Soạn từng câu
              </button>
            </p>
          </section>
        ) : (
          <>
            <ol className="quick-list">
              {draft.questions.map((question, index) => (
                <QuestionCard
                  key={question.key}
                  question={question}
                  number={index + 1}
                  last={index === draft.questions.length - 1}
                  editing={editing === question.key}
                  onEdit={(open) => setEditing(open ? question.key : null)}
                  onChange={setQuestion}
                  onRemove={() => change({ questions: draft.questions.filter((other) => other.key !== question.key) })}
                  onMove={(step) => move(index, step)}
                />
              ))}
            </ol>
            <div className="quick-add">
              <button type="button" className="btn btn-secondary" onClick={addBlank}>
                <Plus className="ic" aria-hidden="true" /> Thêm một câu
              </button>
              <button type="button" className="btn btn-secondary" onClick={() => setPasting(true)}>
                <ClipboardPaste className="ic" aria-hidden="true" /> Dán thêm đề
              </button>
            </div>
          </>
        )}
      </div>

      <aside className="quick-edit-aside">
        <section className="panel quick-settings">
          <h2 className="panel-title">Cách làm bài</h2>
          <fieldset className="mode-cards">
            <legend className="sr-only">Cách làm bài</legend>
            {MODES.map((mode) => (
              <label key={mode.id} className={draft.mode === mode.id ? "mode-card is-on" : "mode-card"}>
                <input type="radio" name="cach-lam" checked={draft.mode === mode.id} onChange={() => change({ mode: mode.id })} />
                <b>{mode.label}</b>
                <span>{mode.text}</span>
              </label>
            ))}
          </fieldset>
          <div className="field">
            <label className="field-label" htmlFor="so-phut">
              Thời gian làm bài (phút)
            </label>
            <div className="minute-row">
              <input
                id="so-phut"
                type="number"
                inputMode="numeric"
                className="input"
                min={1}
                max={300}
                value={draft.duration}
                onChange={(event) => change({ duration: event.target.value })}
              />
              {MINUTES.map((minutes) => (
                <button key={minutes} type="button" className="chip" aria-pressed={draft.duration === String(minutes)} onClick={() => change({ duration: String(minutes) })}>
                  {minutes}
                </button>
              ))}
            </div>
          </div>
          {draft.mode === "anytime" && (
            <label className="filter">
              <span>Hạn chót (không bắt buộc)</span>
              <input type="datetime-local" className="input" value={draft.endsAt} onChange={(event) => change({ endsAt: event.target.value })} />
            </label>
          )}
          <label className="filter">
            <span>Học sinh xem được</span>
            <select value={draft.show} onChange={(event) => change({ show: event.target.value as QuickShow })}>
              {(Object.keys(QUICK_SHOW_LABEL) as QuickShow[]).map((key) => (
                <option key={key} value={key}>
                  {QUICK_SHOW_LABEL[key]}
                </option>
              ))}
            </select>
          </label>
          <label className="toggle" htmlFor="xao-cau">
            <input id="xao-cau" type="checkbox" role="switch" checked={draft.shuffle} onChange={(event) => change({ shuffle: event.target.checked })} />
            <span className="toggle-track" aria-hidden="true" />
            <span>Xáo câu hỏi và phương án</span>
          </label>
          <details className="quick-roster" open={names.length > 0 || undefined}>
            <summary>Danh sách học sinh{names.length > 0 && <span className="chip-count">{names.length}</span>}</summary>
            <p className="field-hint">Có danh sách thì học sinh chọn đúng tên mình, và bạn biết ai vắng. Mỗi dòng một tên.</p>
            <label className="sr-only" htmlFor="danh-sach">
              Danh sách học sinh, mỗi dòng một tên
            </label>
            <textarea
              id="danh-sach"
              className="input textarea"
              rows={6}
              placeholder={"Nguyễn Minh An\nTrần Bảo Châu"}
              value={draft.roster}
              onChange={(event) => change({ roster: event.target.value })}
            />
          </details>
        </section>
        <div className="quick-open">
          <p>
            {draft.questions.length === 0
              ? "Thêm câu hỏi rồi mở phòng để lấy mã."
              : todo.length
                ? `Còn ${todo.length} câu chưa xong.`
                : `${draft.questions.length} câu, ${draft.duration || "?"} phút. Sẵn sàng.`}
          </p>
          <Button type="button" block loading={opening} disabled={draft.questions.length === 0} onClick={() => void openRoom()}>
            {todo.length && draft.questions.length ? `Tới câu ${todo[0].number}` : "Mở phòng và lấy mã"}
          </Button>
        </div>
        {onRemove && (
          <button type="button" className="btn btn-quiet btn-small btn-quiet-danger quick-remove" onClick={onRemove}>
            <Trash2 className="ic" aria-hidden="true" /> Xoá bài này
          </button>
        )}
      </aside>

      <Modal open={pasting} title="Dán thêm đề" wide sticky onClose={() => setPasting(false)}>
        <PastePanel onAdd={add} onCancel={() => setPasting(false)} />
      </Modal>
    </div>
  );
}
