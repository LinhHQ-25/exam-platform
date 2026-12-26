import { FileUp } from "lucide-react";
import { useDeferredValue, useMemo, useRef, useState } from "react";

import { errorText } from "../../api";
import { LETTERS } from "../../lms";
import { quickApi, quickProblem, type ReadFile } from "../../quick";
import { parseExam, PASTE_EXAMPLE, type ParsedQuestion } from "../../quickParse";
import Button from "../Button";
import Figures from "../Figures";
import RichText from "../RichText";

/** Câu nói lại những gì vừa đọc được trong tệp Word, nhất là phần không đọc được để người dạy bổ sung. */
function report({ pictures, formulas, unread }: ReadFile): string {
  const found = [pictures && `${pictures} hình`, formulas && `${formulas} công thức`].filter(Boolean).join(" và ");
  const lost = unread ? `${unread} hình hoặc công thức kiểu cũ (MathType) không đọc được, hãy chụp lại rồi dán vào câu hỏi.` : "";
  return [found && `Đã lấy ${found}.`, lost].filter(Boolean).join(" ");
}

/** Dán cả đề vào một ô, xem ngay máy đọc được những câu nào. */
export default function PastePanel({
  onAdd,
  onCancel,
  action = "vào đề",
  skipUnfinished = false,
}: {
  onAdd: (questions: ParsedQuestion[]) => void | Promise<void>;
  onCancel?: () => void;
  /** Nơi các câu được đưa tới, ghi trên nút. */
  action?: string;
  /** Chỉ lấy những câu đã đủ đáp án. */
  skipUnfinished?: boolean;
}) {
  const [text, setText] = useState("");
  const [busy, setBusy] = useState<"read" | "add" | null>(null);
  const [error, setError] = useState("");
  const [note, setNote] = useState("");
  const fileRef = useRef<HTMLInputElement>(null);
  const shown = useDeferredValue(text);
  const questions = useMemo(() => parseExam(shown), [shown]);
  const missing = questions.filter((question) => quickProblem(question)).length;
  const taken = skipUnfinished ? questions.filter((question) => !quickProblem(question)) : questions;

  async function readFile(file: File | undefined) {
    if (!file) return;
    setBusy("read");
    setError("");
    setNote("");
    try {
      const found = await quickApi.readFile(file);
      setText(found.text);
      setNote(report(found));
    } catch (caught) {
      setError(errorText(caught, "Không đọc được tệp."));
    } finally {
      setBusy(null);
      if (fileRef.current) fileRef.current.value = "";
    }
  }

  async function add() {
    setBusy("add");
    setError("");
    try {
      await onAdd(taken);
      setText("");
      setNote("");
    } catch (caught) {
      setError(errorText(caught, "Chưa thêm được. Thử lại."));
    } finally {
      setBusy(null);
    }
  }

  return (
    <div className="paste">
      <div className="paste-input">
        <label className="field-label" htmlFor="dan-de">
          Dán đề vào đây
        </label>
        <textarea
          id="dan-de"
          className="input textarea"
          value={text}
          placeholder={PASTE_EXAMPLE}
          spellCheck={false}
          onChange={(event) => setText(event.target.value)}
        />
        {error && (
          <p className="field-error" role="alert">
            {error}
          </p>
        )}
        {note && (
          <p className="paste-note" role="status">
            {note}
          </p>
        )}
        <div className="paste-tools">
          <input ref={fileRef} type="file" accept=".docx" hidden onChange={(event) => void readFile(event.target.files?.[0])} />
          <Button type="button" variant="secondary" className="btn-small" loading={busy === "read"} onClick={() => fileRef.current?.click()}>
            <FileUp className="ic" aria-hidden="true" /> Lấy từ tệp Word
          </Button>
          {!text && (
            <button type="button" className="text-button" onClick={() => setText(PASTE_EXAMPLE)}>
              Dùng thử đề mẫu
            </button>
          )}
        </div>
        <p className="field-hint">
          Đáp án đúng nhận ra qua dấu * trước chữ cái, dòng “Đáp án: B”, hoặc bảng đáp án cuối đề. Lấy từ tệp Word thì có thêm hình, công thức Equation và chữ cái
          gạch chân hay tô đỏ.
        </p>
      </div>
      <div className="paste-preview" aria-live="polite">
        <p className="field-label">
          {questions.length ? `Đọc được ${questions.length} câu` : "Các câu đọc được hiện ở đây"}
          {missing > 0 && (
            <span className="quick-problem">
              {missing} câu chưa có đáp án{skipUnfinished && ", sẽ bỏ qua"}
            </span>
          )}
        </p>
        <ol className="paste-list">
          {questions.map((question, index) => (
            <li key={index} className={quickProblem(question) ? "is-unfinished" : undefined}>
              <p>
                <b>{index + 1}.</b> <RichText text={question.text} />
              </p>
              <Figures images={question.images} label={`câu ${index + 1}`} />
              {question.kind === "short" ? (
                <p className="quick-accepts">Trả lời ngắn: {question.accepts.join(" hoặc ") || "chưa có đáp án"}</p>
              ) : (
                <ul>
                  {question.options.map((option, at) => (
                    <li key={at} className={question.answers.includes(at + 1) ? "is-right" : undefined}>
                      {LETTERS[at]}. <RichText text={option} />
                    </li>
                  ))}
                </ul>
              )}
            </li>
          ))}
        </ol>
        <div className="form-actions form-actions-end">
          {onCancel && (
            <button type="button" className="btn btn-quiet" onClick={onCancel}>
              Huỷ
            </button>
          )}
          <Button type="button" disabled={taken.length === 0} loading={busy === "add"} onClick={() => void add()}>
            {taken.length ? `Đưa ${taken.length} câu ${action}` : `Đưa ${action}`}
          </Button>
        </div>
      </div>
    </div>
  );
}
