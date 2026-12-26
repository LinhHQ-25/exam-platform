import { Plus, Trash2 } from "lucide-react";
import { useId, useRef, useState, type FormEvent } from "react";

import { errorText } from "../api";
import { DIFFICULTY_LABEL, KIND_LABEL, LETTERS, type Kind, type QuestionInput } from "../lms";
import Button from "./Button";
import FormulaPreview from "./FormulaPreview";
import PicturePicker, { usePictures } from "./PicturePicker";
import { imagesIn } from "../pictures";

export const EMPTY_QUESTION: QuestionInput = {
  kind: "single",
  chapter: "",
  difficulty: 2,
  content: "",
  explanation: "",
  rubric: "",
  images: [],
  choices: [
    { content: "", is_correct: true },
    { content: "", is_correct: false },
    { content: "", is_correct: false },
    { content: "", is_correct: false },
  ],
};

function problemOf(values: QuestionInput): string {
  if (!values.content.trim()) return "Nhập nội dung câu hỏi.";
  if (values.kind === "essay") return "";
  const filled = values.choices.filter((choice) => choice.content.trim());
  if (filled.length < 2) return "Câu trắc nghiệm cần ít nhất 2 phương án có nội dung.";
  const correct = filled.filter((choice) => choice.is_correct).length;
  if (values.kind === "single" && correct !== 1) return "Chọn đúng một đáp án đúng.";
  if (values.kind === "multiple" && correct < 1) return "Chọn ít nhất một đáp án đúng.";
  const texts = filled.map((choice) => choice.content.trim().toLowerCase());
  if (new Set(texts).size !== texts.length) return "Có hai phương án trùng nội dung.";
  return "";
}

export default function QuestionEditor({
  initial,
  chapters,
  submitLabel,
  onSave,
  onCancel,
  allowAddAnother = false,
}: {
  initial: QuestionInput;
  chapters: string[];
  submitLabel: string;
  onSave: (values: QuestionInput, addAnother: boolean) => Promise<void>;
  onCancel: () => void;
  allowAddAnother?: boolean;
}) {
  const id = useId();
  const [values, setValues] = useState<QuestionInput>(initial);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState<"save" | "again" | null>(null);
  const contentRef = useRef<HTMLTextAreaElement>(null);
  const setImages = (images: string[]) => setValues((current) => ({ ...current, images }));
  const pictures = usePictures(values.images, setImages);

  function setKind(kind: Kind) {
    setValues((current) => {
      let choices = current.choices.length ? current.choices : EMPTY_QUESTION.choices;
      if (kind === "single") {
        const first = choices.findIndex((choice) => choice.is_correct);
        choices = choices.map((choice, index) => ({ ...choice, is_correct: index === Math.max(first, 0) }));
      }
      return { ...current, kind, choices };
    });
  }

  function setChoice(index: number, patch: Partial<{ content: string; is_correct: boolean }>) {
    setValues((current) => ({
      ...current,
      choices: current.choices.map((choice, i) => {
        if (current.kind === "single" && patch.is_correct) return { ...choice, is_correct: i === index };
        return i === index ? { ...choice, ...patch } : choice;
      }),
    }));
  }

  async function submit(event: FormEvent | null, addAnother: boolean) {
    event?.preventDefault();
    const problem = problemOf(values);
    if (problem) {
      setError(problem);
      if (!values.content.trim()) contentRef.current?.focus();
      return;
    }
    setError("");
    setBusy(addAnother ? "again" : "save");
    try {
      await onSave(
        {
          ...values,
          choices: values.kind === "essay" ? [] : values.choices.filter((choice) => choice.content.trim()),
        },
        addAnother,
      );
      if (addAnother) {
        setValues({ ...EMPTY_QUESTION, chapter: values.chapter, difficulty: values.difficulty, kind: values.kind });
        contentRef.current?.focus();
      }
    } catch (caught) {
      setError(errorText(caught, "Không lưu được câu hỏi. Thử lại."));
    } finally {
      setBusy(null);
    }
  }

  const isEssay = values.kind === "essay";

  return (
    <form className="question-editor" onSubmit={(event) => void submit(event, false)} noValidate>
      {error && (
        <div className="alert alert-danger" role="alert">
          {error}
        </div>
      )}

      <fieldset className="pill-group">
        <legend className="field-label">Loại câu</legend>
        <div className="pill-options">
          {(Object.keys(KIND_LABEL) as Kind[]).map((kind) => (
            <label key={kind} className="pill-option">
              <input type="radio" name={`${id}-kind`} checked={values.kind === kind} onChange={() => setKind(kind)} />
              <span>{KIND_LABEL[kind]}</span>
            </label>
          ))}
        </div>
      </fieldset>

      <div className="field">
        <label className="field-label" htmlFor={`${id}-content`}>
          Nội dung câu hỏi
        </label>
        <textarea
          id={`${id}-content`}
          ref={contentRef}
          className="input textarea"
          rows={3}
          value={values.content}
          maxLength={10000}
          onChange={(event) => setValues({ ...values, content: event.target.value })}
          onPaste={(event) => {
            const files = imagesIn(event.clipboardData);
            if (files.length === 0) return;
            event.preventDefault();
            void pictures.add(files);
          }}
        />
        <FormulaPreview texts={[values.content, ...values.choices.map((choice) => choice.content), values.explanation]} />
        <PicturePicker images={values.images} onChange={setImages} pictures={pictures} />
      </div>

      {!isEssay && (
        <fieldset className="choice-editor">
          <legend className="field-label">
            Phương án <span className="field-label-note">{values.kind === "single" ? "chọn một đáp án đúng" : "chọn mọi đáp án đúng"}</span>
          </legend>
          <ol>
            {values.choices.map((choice, index) => (
              <li key={index} className={choice.is_correct ? "is-correct" : ""}>
                <label className="choice-correct">
                  <input
                    type={values.kind === "single" ? "radio" : "checkbox"}
                    name={`${id}-correct`}
                    checked={choice.is_correct}
                    onChange={(event) => setChoice(index, { is_correct: event.target.checked })}
                  />
                  <span className="sr-only">{LETTERS[index]} là đáp án đúng</span>
                  <span className="choice-letter" aria-hidden="true">
                    {LETTERS[index]}
                  </span>
                </label>
                <input
                  className="input"
                  aria-label={`Phương án ${LETTERS[index]}`}
                  value={choice.content}
                  maxLength={2000}
                  onChange={(event) => setChoice(index, { content: event.target.value })}
                />
                <button
                  type="button"
                  className="icon-button"
                  aria-label={`Xoá phương án ${LETTERS[index]}`}
                  disabled={values.choices.length <= 2}
                  onClick={() =>
                    setValues({ ...values, choices: values.choices.filter((_, i) => i !== index) })
                  }
                >
                  <Trash2 className="ic" aria-hidden="true" />
                </button>
              </li>
            ))}
          </ol>
          {values.choices.length < 8 && (
            <button
              type="button"
              className="text-button add-choice"
              onClick={() => setValues({ ...values, choices: [...values.choices, { content: "", is_correct: false }] })}
            >
              <Plus className="ic ic-small" aria-hidden="true" /> Thêm phương án
            </button>
          )}
        </fieldset>
      )}

      <div className="form-row">
        <div className="field">
          <label className="field-label" htmlFor={`${id}-chapter`}>
            Chương
          </label>
          <input
            id={`${id}-chapter`}
            className="input"
            list={`${id}-chapters`}
            value={values.chapter}
            maxLength={150}
            placeholder="Ví dụ: Chương 3. SQL"
            onChange={(event) => setValues({ ...values, chapter: event.target.value })}
          />
          <datalist id={`${id}-chapters`}>
            {chapters.map((chapter) => (
              <option key={chapter} value={chapter} />
            ))}
          </datalist>
        </div>
        <fieldset className="pill-group">
          <legend className="field-label">Độ khó</legend>
          <div className="pill-options">
            {[1, 2, 3].map((level) => (
              <label key={level} className="pill-option">
                <input
                  type="radio"
                  name={`${id}-difficulty`}
                  checked={values.difficulty === level}
                  onChange={() => setValues({ ...values, difficulty: level })}
                />
                <span>{DIFFICULTY_LABEL[level]}</span>
              </label>
            ))}
          </div>
        </fieldset>
      </div>

      <div className="field">
        <label className="field-label" htmlFor={`${id}-explanation`}>
          {isEssay ? "Đáp án gợi ý" : "Lời giải"} <span className="field-label-note">sinh viên thấy khi xem lại bài</span>
        </label>
        <textarea
          id={`${id}-explanation`}
          className="input textarea"
          rows={2}
          value={values.explanation}
          maxLength={10000}
          onChange={(event) => setValues({ ...values, explanation: event.target.value })}
        />
      </div>

      {isEssay && (
        <div className="field">
          <label className="field-label" htmlFor={`${id}-rubric`}>
            Barem chấm <span className="field-label-note">AI chấm theo barem này, sinh viên không thấy</span>
          </label>
          <textarea
            id={`${id}-rubric`}
            className="input textarea"
            rows={3}
            value={values.rubric}
            maxLength={10000}
            placeholder="Ví dụ: Nêu đúng điều kiện 2NF: 1 điểm. Nêu đúng phụ thuộc bắc cầu: 2 điểm. Ví dụ đúng: 2 điểm."
            onChange={(event) => setValues({ ...values, rubric: event.target.value })}
          />
        </div>
      )}

      <div className="form-actions form-actions-end">
        <button type="button" className="btn btn-quiet" onClick={onCancel}>
          Huỷ
        </button>
        {allowAddAnother && (
          <Button type="button" variant="secondary" loading={busy === "again"} disabled={busy !== null || pictures.busy} onClick={() => void submit(null, true)}>
            Lưu và thêm câu khác
          </Button>
        )}
        <Button type="submit" loading={busy === "save"} disabled={busy !== null || pictures.busy}>
          {submitLabel}
        </Button>
      </div>
    </form>
  );
}
