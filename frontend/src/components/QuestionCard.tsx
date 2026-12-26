import type { ReactNode } from "react";

import { DIFFICULTY_LABEL, KIND_LABEL, LETTERS, type QuestionInput } from "../lms";
import Figures from "./Figures";
import RichText from "./RichText";

// Thẻ hiển thị một câu hỏi: loại, độ khó, chương, nội dung và đáp án (đáp án đúng được tô).
export default function QuestionCard({
  question,
  number,
  meta,
  actions,
  compact = false,
}: {
  question: QuestionInput;
  number?: number;
  meta?: ReactNode;
  actions?: ReactNode;
  compact?: boolean;
}) {
  return (
    <article className={compact ? "q-card q-card-compact" : "q-card"}>
      <div className="q-card-head">
        <span className={`q-kind q-kind-${question.kind}`}>{KIND_LABEL[question.kind]}</span>
        <span className={`q-level q-level-${question.difficulty}`}>{DIFFICULTY_LABEL[question.difficulty]}</span>
        {question.chapter && <span className="q-chapter">{question.chapter}</span>}
        {meta}
      </div>
      <p className="q-content">
        {number !== undefined && <b>Câu {number}. </b>}
        <RichText text={question.content} />
      </p>
      {!compact && <Figures images={question.images} label={number !== undefined ? `câu ${number}` : undefined} />}
      {question.kind !== "essay" && !compact && (
        <ol className="q-choices">
          {question.choices.map((choice, index) => (
            <li key={index} className={choice.is_correct ? "is-correct" : ""}>
              <span className="q-letter">{LETTERS[index]}</span>
              <span>
                <RichText text={choice.content} />
              </span>
              {choice.is_correct && <span className="sr-only"> (đáp án đúng)</span>}
            </li>
          ))}
        </ol>
      )}
      {question.kind === "essay" && question.rubric && !compact && (
        <p className="q-rubric">
          <b>Barem: </b>
          <RichText text={question.rubric} />
        </p>
      )}
      {actions && <div className="q-card-actions">{actions}</div>}
    </article>
  );
}
