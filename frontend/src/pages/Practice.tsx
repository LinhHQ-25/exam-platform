import { useCallback, useEffect, useRef, useState } from "react";
import { Link, useParams } from "react-router-dom";

import { subjectStyle } from "../components/ElementTile";
import Wordmark from "../components/Wordmark";
import { findSet, subjectOf, type QuestionSet } from "../data/library";
import { useDocumentTitle } from "../useDocumentTitle";
import NotFoundPage from "./NotFound";

const LETTERS = ["A", "B", "C", "D"];

function formatScore(correct: number, total: number): string {
  const score = Math.round((correct / total) * 100) / 10;
  return score.toLocaleString("vi-VN", { maximumFractionDigits: 1 });
}

function formatClock(seconds: number): string {
  const minutes = Math.floor(seconds / 60);
  return `${String(minutes).padStart(2, "0")}:${String(seconds % 60).padStart(2, "0")}`;
}

function Results({ set, answers, onRestart }: { set: QuestionSet; answers: (number | null)[]; onRestart: () => void }) {
  const correct = set.questions.filter((question, index) => answers[index] === question.answer).length;
  const headingRef = useRef<HTMLHeadingElement>(null);
  useEffect(() => headingRef.current?.focus(), []);

  return (
    <div className="results">
      <div className="results-summary">
        <div className="score-ring" aria-hidden="true">
          <svg viewBox="0 0 120 80">
            <path d="M60 6C28 4 8 22 9 41c1 21 26 34 55 33 30-1 49-17 47-36C109 18 88 7 57 9" />
          </svg>
          <span>{formatScore(correct, set.questions.length)}</span>
        </div>
        <div>
          <h1 className="page-title" tabIndex={-1} ref={headingRef}>
            Bạn đúng {correct}/{set.questions.length} câu
          </h1>
          <p className="page-intro">
            Điểm quy đổi thang 10: {formatScore(correct, set.questions.length)}. Kết quả lần này chưa được lưu lại.
          </p>
          <div className="results-actions">
            <button type="button" className="btn btn-primary" onClick={onRestart}>
              Làm lại
            </button>
            <Link className="btn btn-secondary" to={`/de/${set.id}`}>
              Về trang đề
            </Link>
            <Link className="btn btn-quiet" to="/thu-vien">
              Tìm đề khác
            </Link>
          </div>
        </div>
      </div>

      <ol className="review">
        {set.questions.map((question, index) => {
          const chosen = answers[index];
          const isCorrect = chosen === question.answer;
          return (
            <li key={index} className={isCorrect ? "review-item is-correct" : "review-item is-wrong"}>
              <p className="review-question">
                <span className="review-badge">{isCorrect ? "Đúng" : chosen === null ? "Bỏ trống" : "Sai"}</span>
                Câu {index + 1}. {question.text}
              </p>
              <p className="review-answer">
                {chosen !== null && !isCorrect && (
                  <>
                    Bạn chọn {LETTERS[chosen]}. {question.options[chosen]}.{" "}
                  </>
                )}
                Đáp án đúng: {LETTERS[question.answer]}. {question.options[question.answer]}
              </p>
              <p className="review-explanation">{question.explanation}</p>
            </li>
          );
        })}
      </ol>
    </div>
  );
}

export default function PracticePage() {
  const { id, mode } = useParams();
  const set = findSet(id);
  const isExam = mode === "kiem-tra";
  useDocumentTitle(set ? `${isExam ? "Kiểm tra" : "Ôn tập"}: ${set.title}` : "Không tìm thấy đề");

  const total = set?.questions.length ?? 0;
  const [index, setIndex] = useState(0);
  const [answers, setAnswers] = useState<(number | null)[]>(() => Array(total).fill(null));
  const [checked, setChecked] = useState<boolean[]>(() => Array(total).fill(false));
  const [finished, setFinished] = useState(false);
  const [confirming, setConfirming] = useState(false);
  const [secondsLeft, setSecondsLeft] = useState((set?.minutes ?? 0) * 60);
  const questionRef = useRef<HTMLHeadingElement>(null);

  const restart = useCallback(() => {
    setIndex(0);
    setAnswers(Array(total).fill(null));
    setChecked(Array(total).fill(false));
    setFinished(false);
    setConfirming(false);
    setSecondsLeft((set?.minutes ?? 0) * 60);
  }, [set, total]);

  useEffect(() => {
    if (!isExam || finished) return;
    const timer = window.setInterval(() => {
      setSecondsLeft((value) => {
        if (value <= 1) {
          setFinished(true);
          return 0;
        }
        return value - 1;
      });
    }, 1000);
    return () => window.clearInterval(timer);
  }, [isExam, finished]);

  const isChecked = checked[index];
  const choose = useCallback(
    (choice: number) => {
      if (!isExam && checked[index]) return;
      setAnswers((current) => current.map((value, i) => (i === index ? choice : value)));
    },
    [checked, index, isExam],
  );

  function goTo(next: number) {
    setIndex(next);
    setConfirming(false);
    requestAnimationFrame(() => questionRef.current?.focus());
  }

  useEffect(() => {
    function onKey(event: KeyboardEvent) {
      if (finished || event.target instanceof HTMLInputElement) return;
      const position = LETTERS.indexOf(event.key.toUpperCase());
      if (position >= 0) choose(position);
    }
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [choose, finished]);

  if (!set) return <NotFoundPage />;
  const subject = subjectOf(set.subjectId);
  const question = set.questions[index];
  const chosen = answers[index];
  const unanswered = answers.filter((value) => value === null).length;

  function submit() {
    if (unanswered > 0 && !confirming) {
      setConfirming(true);
      return;
    }
    setFinished(true);
  }

  function optionState(choice: number): string {
    if (isExam || !isChecked) return chosen === choice ? "is-selected" : "";
    if (choice === question.answer) return "is-correct";
    if (choice === chosen) return "is-wrong";
    return "is-muted";
  }

  return (
    <div className="practice" style={subjectStyle(subject)}>
      <header className="practice-top">
        <div className="container practice-top-inner">
          <Wordmark />
          <div className="practice-title">
            <span>{isExam ? "Làm như bài kiểm tra" : "Ôn tập từng câu"}</span>
            <strong>{set.title}</strong>
          </div>
          {isExam && !finished && (
            <span className={secondsLeft <= 60 ? "countdown countdown-urgent" : "countdown"} role="timer" aria-live="off">
              <span className="countdown-dot" aria-hidden="true" />
              Còn {formatClock(secondsLeft)}
            </span>
          )}
          <Link className="btn btn-quiet btn-small" to={`/de/${set.id}`}>
            Thoát
          </Link>
        </div>
      </header>

      <main className="container practice-main" id="noi-dung">
        {finished ? (
          <Results set={set} answers={answers} onRestart={restart} />
        ) : (
          <div className="practice-layout">
            <section className="question-sheet" aria-labelledby="question-text">
              <p className="question-count">
                Câu {index + 1} / {total}
              </p>
              <h1 id="question-text" className="question-text" tabIndex={-1} ref={questionRef}>
                {question.text}
              </h1>

              <div className="options" role="radiogroup" aria-labelledby="question-text">
                {question.options.map((option, choice) => (
                  <button
                    key={choice}
                    type="button"
                    role="radio"
                    aria-checked={chosen === choice}
                    className={`option ${optionState(choice)}`}
                    onClick={() => choose(choice)}
                    disabled={!isExam && isChecked}
                  >
                    <span className="option-bubble">{LETTERS[choice]}</span>
                    <span className="option-text">{option}</span>
                  </button>
                ))}
              </div>

              {!isExam && isChecked && (
                <div className={chosen === question.answer ? "feedback is-correct" : "feedback is-wrong"} role="status">
                  <p className="feedback-title">
                    {chosen === question.answer ? "Chính xác" : `Chưa đúng. Đáp án đúng là ${LETTERS[question.answer]}`}
                  </p>
                  <p>{question.explanation}</p>
                </div>
              )}

              <div className="question-actions">
                <button type="button" className="btn btn-secondary" onClick={() => goTo(index - 1)} disabled={index === 0}>
                  Câu trước
                </button>
                {!isExam && !isChecked ? (
                  <button
                    type="button"
                    className="btn btn-primary"
                    disabled={chosen === null}
                    onClick={() => setChecked((current) => current.map((value, i) => (i === index ? true : value)))}
                  >
                    Kiểm tra đáp án
                  </button>
                ) : index < total - 1 ? (
                  <button type="button" className="btn btn-primary" onClick={() => goTo(index + 1)}>
                    Câu tiếp theo
                  </button>
                ) : (
                  <button type="button" className="btn btn-primary" onClick={submit}>
                    {isExam ? "Nộp bài" : "Xem kết quả"}
                  </button>
                )}
              </div>
              <p className="keyboard-hint">Mẹo: bấm phím A, B, C, D để chọn nhanh.</p>
            </section>

            <aside className="answer-panel" aria-label="Danh sách câu">
              <p className="answer-panel-title">Phiếu trả lời</p>
              <ol className="answer-grid">
                {set.questions.map((item, i) => {
                  const state =
                    answers[i] === null
                      ? ""
                      : !isExam && checked[i]
                        ? answers[i] === item.answer
                          ? "is-correct"
                          : "is-wrong"
                        : "is-answered";
                  return (
                    <li key={i}>
                      <button
                        type="button"
                        className={`answer-cell ${state} ${i === index ? "is-current" : ""}`}
                        onClick={() => goTo(i)}
                        aria-label={`Câu ${i + 1}${answers[i] !== null ? `, đã chọn ${LETTERS[answers[i]!]}` : ", chưa làm"}`}
                        aria-current={i === index ? "step" : undefined}
                      >
                        <span>{i + 1}</span>
                        <em>{answers[i] !== null ? LETTERS[answers[i]!] : ""}</em>
                      </button>
                    </li>
                  );
                })}
              </ol>
              <p className="answer-panel-meta">
                Đã làm {total - unanswered}/{total} câu
              </p>
              {isExam && (
                <>
                  <button type="button" className="btn btn-primary btn-block" onClick={submit}>
                    Nộp bài
                  </button>
                  {confirming && (
                    <p className="confirm-note" role="alert">
                      Còn {unanswered} câu chưa làm. Bấm Nộp bài lần nữa để nộp luôn.
                    </p>
                  )}
                </>
              )}
            </aside>
          </div>
        )}
      </main>
    </div>
  );
}
