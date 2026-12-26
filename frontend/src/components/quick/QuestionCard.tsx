import { Check, ChevronDown, ChevronUp, PencilLine, Plus, Trash2 } from "lucide-react";
import { useId, useRef } from "react";

import { LETTERS } from "../../lms";
import { QUICK_KIND_LABEL, quickProblem, type QuickKind } from "../../quick";
import type { DraftQuestion } from "./draft";
import Figures from "../Figures";
import RichText from "../RichText";
import FormulaPreview from "../FormulaPreview";
import PicturePicker, { usePictures } from "../PicturePicker";
import { imagesIn } from "../../pictures";

/** Bấm vào chữ cái để chọn đáp án đúng, không cần mở phần sửa. */
function pick(question: DraftQuestion, at: number): DraftQuestion {
  if (question.kind === "single") return { ...question, answers: question.answers.includes(at) ? [] : [at] };
  const answers = question.answers.includes(at) ? question.answers.filter((other) => other !== at) : [...question.answers, at].sort();
  return { ...question, answers };
}

function Editor({ question, onChange }: { question: DraftQuestion; onChange: (question: DraftQuestion) => void }) {
  const id = useId();
  // Hình gửi xong thì câu có thể đã được gõ thêm, nên phải ghép vào bản mới nhất.
  const latest = useRef(question);
  latest.current = question;
  const setImages = (images: string[]) => onChange({ ...latest.current, images });
  const pictures = usePictures(question.images, setImages);
  const setOption = (index: number, value: string) => onChange({ ...question, options: question.options.map((option, at) => (at === index ? value : option)) });

  function setKind(kind: QuickKind) {
    const options = kind === "short" || question.options.length ? question.options : ["", "", "", ""];
    onChange({ ...question, kind, options, answers: kind === "single" ? question.answers.slice(0, 1) : question.answers });
  }

  function removeOption(index: number) {
    onChange({
      ...question,
      options: question.options.filter((_, at) => at !== index),
      answers: question.answers.filter((at) => at !== index + 1).map((at) => (at > index + 1 ? at - 1 : at)),
    });
  }

  return (
    <div className="quick-editor">
      <div className="pill-options" role="radiogroup" aria-label="Loại câu">
        {(Object.keys(QUICK_KIND_LABEL) as QuickKind[]).map((kind) => (
          <label key={kind} className="pill-option">
            <input type="radio" name={`${id}-kind`} checked={question.kind === kind} onChange={() => setKind(kind)} />
            <span>{QUICK_KIND_LABEL[kind]}</span>
          </label>
        ))}
      </div>
      <div className="field">
        <label className="field-label" htmlFor={`${id}-text`}>
          Câu hỏi
        </label>
        <textarea
          id={`${id}-text`}
          className="input textarea"
          rows={2}
          maxLength={5000}
          autoFocus
          value={question.text}
          onChange={(event) => onChange({ ...question, text: event.target.value })}
          onPaste={(event) => {
            const files = imagesIn(event.clipboardData);
            if (files.length === 0) return;
            event.preventDefault();
            void pictures.add(files);
          }}
        />
        <FormulaPreview texts={[question.text, ...question.options, question.explanation]} />
        <PicturePicker images={question.images} onChange={setImages} pictures={pictures} />
      </div>
      {question.kind === "short" ? (
        <div className="field">
          <label className="field-label" htmlFor={`${id}-accept`}>
            Đáp án đúng
          </label>
          <input
            id={`${id}-accept`}
            className="input"
            maxLength={400}
            placeholder="Ví dụ: 2,5"
            value={question.accepts.join(" | ")}
            onChange={(event) => onChange({ ...question, accepts: event.target.value.split("|").map((part, index) => (index ? part.replace(/^ /, "") : part)) })}
          />
          <p className="field-hint">Nhiều cách viết thì ngăn bằng dấu |. Không phân biệt chữ hoa; 2,5 và 2.50 được tính như nhau.</p>
        </div>
      ) : (
        <div className="field">
          <span className="field-label">
            Phương án <span className="field-label-note">bấm chữ cái để chọn đáp án đúng</span>
          </span>
          <ol className="quick-options">
            {question.options.map((option, index) => (
              <li key={index}>
                <button
                  type="button"
                  className={question.answers.includes(index + 1) ? "quick-letter is-right" : "quick-letter"}
                  aria-pressed={question.answers.includes(index + 1)}
                  aria-label={`${LETTERS[index]} là đáp án đúng`}
                  onClick={() => onChange(pick(question, index + 1))}
                >
                  {LETTERS[index]}
                </button>
                <input className="input" maxLength={1000} aria-label={`Phương án ${LETTERS[index]}`} value={option} onChange={(event) => setOption(index, event.target.value)} />
                <button type="button" className="icon-button" aria-label={`Xoá phương án ${LETTERS[index]}`} disabled={question.options.length <= 2} onClick={() => removeOption(index)}>
                  <Trash2 className="ic" aria-hidden="true" />
                </button>
              </li>
            ))}
          </ol>
          {question.options.length < 8 && (
            <button type="button" className="text-button add-choice" onClick={() => onChange({ ...question, options: [...question.options, ""] })}>
              <Plus className="ic ic-small" aria-hidden="true" /> Thêm phương án
            </button>
          )}
        </div>
      )}
      <div className="field">
        <label className="field-label" htmlFor={`${id}-why`}>
          Lời giải <span className="field-label-note">không bắt buộc</span>
        </label>
        <textarea
          id={`${id}-why`}
          className="input textarea"
          rows={1}
          maxLength={5000}
          value={question.explanation}
          onChange={(event) => onChange({ ...question, explanation: event.target.value })}
        />
      </div>
    </div>
  );
}

export default function QuestionCard({
  question,
  number,
  last,
  editing,
  onEdit,
  onChange,
  onRemove,
  onMove,
}: {
  question: DraftQuestion;
  number: number;
  last: boolean;
  editing: boolean;
  onEdit: (open: boolean) => void;
  onChange: (question: DraftQuestion) => void;
  onRemove: () => void;
  onMove: (step: 1 | -1) => void;
}) {
  const problem = quickProblem(question);
  return (
    <li id={`cau-${question.key}`} className={problem ? "quick-card is-unfinished" : "quick-card"}>
      <div className="quick-card-head">
        <b>Câu {number}</b>
        {problem ? <span className="quick-problem">{problem}</span> : <span className="quick-kind">{QUICK_KIND_LABEL[question.kind]}</span>}
        <span className="quick-card-tools">
          <button type="button" className="icon-button" aria-label={`Đưa câu ${number} lên`} disabled={number === 1} onClick={() => onMove(-1)}>
            <ChevronUp className="ic" aria-hidden="true" />
          </button>
          <button type="button" className="icon-button" aria-label={`Đưa câu ${number} xuống`} disabled={last} onClick={() => onMove(1)}>
            <ChevronDown className="ic" aria-hidden="true" />
          </button>
          <button type="button" className="icon-button" aria-label={`Xoá câu ${number}`} onClick={onRemove}>
            <Trash2 className="ic" aria-hidden="true" />
          </button>
          <button type="button" className="btn btn-secondary btn-small" onClick={() => onEdit(!editing)}>
            {editing ? <Check className="ic" aria-hidden="true" /> : <PencilLine className="ic" aria-hidden="true" />}
            {editing ? "Xong" : "Sửa"}
          </button>
        </span>
      </div>
      {editing ? (
        <Editor question={question} onChange={onChange} />
      ) : (
        <>
          <p className="quick-text">{question.text ? <RichText text={question.text} /> : "Câu hỏi đang trống"}</p>
          <Figures images={question.images} label={`câu ${number}`} />
          {question.kind === "short" ? (
            <p className="quick-accepts">
              Đáp án: <b>{question.accepts.filter(Boolean).join(" hoặc ") || "chưa có"}</b>
            </p>
          ) : (
            <ol className="quick-options is-view">
              {question.options.map((option, index) => (
                <li key={index}>
                  <button
                    type="button"
                    className={question.answers.includes(index + 1) ? "quick-letter is-right" : "quick-letter"}
                    aria-pressed={question.answers.includes(index + 1)}
                    aria-label={`${LETTERS[index]} là đáp án đúng`}
                    title="Bấm để chọn đáp án đúng"
                    onClick={() => onChange(pick(question, index + 1))}
                  >
                    {LETTERS[index]}
                  </button>
                  <span>
                    <RichText text={option} />
                  </span>
                </li>
              ))}
            </ol>
          )}
        </>
      )}
    </li>
  );
}
