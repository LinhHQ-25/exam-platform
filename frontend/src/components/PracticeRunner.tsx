import { useCallback, useEffect, useRef, useState } from "react";
import { Link } from "react-router-dom";

import { ApiError, errorText } from "../api";
import { LETTERS, siteApi, type SampleResult } from "../lms";
import { useDocumentTitle } from "../useDocumentTitle";
import Button from "./Button";
import { subjectStyle } from "./ElementTile";
import Figures from "./Figures";
import Spread, { bucketOf } from "./home/Spread";
import RichText from "./RichText";
import Wordmark from "./Wordmark";

type Picks = number[][];

/** Vị trí các phương án đúng, đếm từ 0, và lời giải. */
export interface Solution {
  answers: number[];
  explanation: string;
}

export interface PracticeItem {
  text: string;
  options: string[];
  images?: string[];
  multiple: boolean;
  /** Đề mẫu và đề đã đóng có sẵn đáp án; câu trong kho ôn tập thì không, phải trả lời rồi máy chủ mới gửi về. */
  solution: Solution | null;
}

export interface PracticeSet {
  title: string;
  course: string;
  minutes: number;
  questions: PracticeItem[];
  /** Có khi đây là đề mẫu công khai: nộp xong thì xem được phổ điểm của mọi người. */
  slug?: string;
}

/** Phần riêng của kho ôn tập: hỏi đáp án từ máy chủ và ôn tiếp mà không phải quay ra chọn lại. */
export interface PracticePort {
  check: (index: number, picks: number[]) => Promise<Solution>;
  onMore: () => void;
  onWrong: (indexes: number[]) => void;
}

function formatScore(correct: number, total: number): string {
  const score = Math.round((correct / total) * 100) / 10;
  return score.toLocaleString("vi-VN", { maximumFractionDigits: 1 });
}

function formatClock(seconds: number): string {
  const minutes = Math.floor(seconds / 60);
  return `${String(minutes).padStart(2, "0")}:${String(seconds % 60).padStart(2, "0")}`;
}

function same(a: number[], b: number[]): boolean {
  return a.length === b.length && [...a].sort().every((value, index) => value === [...b].sort()[index]);
}

function lettersOf(indexes: number[]): string {
  return [...indexes].sort().map((index) => LETTERS[index]).join(", ");
}

function Results({
  set,
  picks,
  solutions,
  graded,
  port,
  onRestart,
  exitTo,
  exitLabel,
}: {
  set: PracticeSet;
  picks: Picks;
  solutions: (Solution | null)[];
  graded: boolean;
  port?: PracticePort;
  onRestart: () => void;
  exitTo: string;
  exitLabel: string;
}) {
  const right = (index: number) => solutions[index] !== null && same(picks[index], solutions[index]!.answers);
  const correct = set.questions.filter((_, index) => right(index)).length;
  const wrong = set.questions.flatMap((_, index) => (solutions[index] && !right(index) ? [index] : []));
  const headingRef = useRef<HTMLHeadingElement>(null);
  const [result, setResult] = useState<SampleResult | null>(null);
  useEffect(() => headingRef.current?.focus(), []);
  useEffect(() => {
    if (!set.slug || !graded) return;
    siteApi
      .finish(set.slug, { picks: Object.fromEntries(picks.map((value, index) => [index, value])) })
      .then(setResult)
      .catch(() => undefined); // Không có phổ điểm thì vẫn xem được kết quả.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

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
            {port
              ? "Đã ghi vào tiến độ ôn của bạn, không tính vào điểm của lớp."
              : `Điểm quy đổi thang 10: ${formatScore(correct, set.questions.length)}. ${
                  set.slug && graded ? "Chỉ điểm số được lưu, không kèm tên hay địa chỉ của bạn." : "Lượt ôn này không được lưu lại."
                }`}
          </p>
          {result && <Spread mine={bucketOf(Number(result.score10))} counts={result.spread} />}
          <div className="results-actions">
            {port ? (
              <>
                <button type="button" className="btn btn-primary" onClick={port.onMore}>
                  Ôn lượt khác
                </button>
                {wrong.length > 0 && (
                  <button type="button" className="btn btn-secondary" onClick={() => port.onWrong(wrong)}>
                    Làm lại {wrong.length} câu sai
                  </button>
                )}
              </>
            ) : (
              <button type="button" className="btn btn-primary" onClick={onRestart}>
                Làm lại
              </button>
            )}
            <Link className={port ? "btn btn-quiet" : "btn btn-secondary"} to={exitTo}>
              {exitLabel}
            </Link>
          </div>
        </div>
      </div>

      <ol className="review">
        {set.questions.map((question, index) => {
          const chosen = picks[index];
          const solution = solutions[index];
          return (
            <li key={index} className={`review-item ${right(index) ? "is-correct" : solution ? "is-wrong" : "is-pending"}`}>
              <p className="review-question">
                <span className="review-badge">{right(index) ? "Đúng" : !solution ? "Chưa làm" : chosen.length === 0 ? "Bỏ trống" : "Sai"}</span>
                Câu {index + 1}. <RichText text={question.text} />
              </p>
              <Figures images={question.images} label={`câu ${index + 1}`} />
              {solution && (
                <p className="review-answer">
                  {chosen.length > 0 && !right(index) && <>Bạn chọn {lettersOf(chosen)}. </>}
                  Đáp án đúng: <RichText text={solution.answers.map((answer) => `${LETTERS[answer]}. ${question.options[answer]}`).join("; ")} />
                </p>
              )}
              {solution?.explanation && (
                <p className="review-explanation">
                  <RichText text={solution.explanation} />
                </p>
              )}
            </li>
          );
        })}
      </ol>
    </div>
  );
}

export default function PracticeRunner({
  set,
  mode,
  port,
  exitTo,
  exitLabel,
}: {
  set: PracticeSet;
  mode: "on-tap" | "kiem-tra";
  port?: PracticePort;
  exitTo: string;
  exitLabel: string;
}) {
  const isExam = mode === "kiem-tra";
  useDocumentTitle(`${isExam ? "Làm thử" : "Ôn tập"}: ${set.title}`);
  const total = set.questions.length;
  const [index, setIndex] = useState(0);
  const [picks, setPicks] = useState<Picks>(() => set.questions.map(() => []));
  const [solutions, setSolutions] = useState<(Solution | null)[]>(() => set.questions.map((question) => question.solution));
  const [checked, setChecked] = useState<boolean[]>(() => Array(total).fill(false));
  const [problem, setProblem] = useState<{ index: number; text: string; gone: boolean } | null>(null);
  const [waiting, setWaiting] = useState(false);
  const [finished, setFinished] = useState(false);
  const [confirming, setConfirming] = useState(false);
  const [secondsLeft, setSecondsLeft] = useState(set.minutes * 60);
  const questionRef = useRef<HTMLHeadingElement>(null);

  const restart = useCallback(() => {
    setIndex(0);
    setPicks(set.questions.map(() => []));
    setChecked(Array(total).fill(false));
    setFinished(false);
    setConfirming(false);
    setSecondsLeft(set.minutes * 60);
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

  const question = set.questions[index];
  const solution = solutions[index];
  const isChecked = checked[index] && solution !== null;
  const chosen = picks[index];
  const trouble = problem?.index === index ? problem : null;
  const frozen = !isExam && (isChecked || waiting || Boolean(trouble?.gone));

  const choose = useCallback(
    (choice: number) => {
      if (frozen || choice >= set.questions[index].options.length) return;
      const many = set.questions[index].multiple;
      setPicks((current) =>
        current.map((value, i) => {
          if (i !== index) return value;
          if (!many) return [choice];
          return value.includes(choice) ? value.filter((item) => item !== choice) : [...value, choice];
        }),
      );
    },
    [frozen, index, set],
  );

  async function check() {
    const at = index;
    const mark = () => setChecked((current) => current.map((value, i) => (i === at ? true : value)));
    if (!port || solutions[at]) return mark();
    setWaiting(true);
    setProblem(null);
    try {
      const found = await port.check(at, picks[at]);
      setSolutions((current) => current.map((value, i) => (i === at ? found : value)));
      mark();
    } catch (caught) {
      // Giảng viên vừa rút hoặc vừa sửa câu này thì gửi lại cũng vô ích, chỉ còn cách sang câu khác.
      const gone = caught instanceof ApiError && (caught.status === 404 || caught.status === 422);
      setProblem({ index: at, text: errorText(caught), gone });
      if (gone) setPicks((current) => current.map((value, i) => (i === at ? [] : value)));
    } finally {
      setWaiting(false);
    }
  }

  function goTo(next: number) {
    setIndex(next);
    setConfirming(false);
    requestAnimationFrame(() => {
      questionRef.current?.focus({ preventScroll: true });
      window.scrollTo({ top: 0 });
    });
  }

  useEffect(() => {
    function onKey(event: KeyboardEvent) {
      if (finished || event.target instanceof HTMLInputElement || event.ctrlKey || event.metaKey) return;
      const position = LETTERS.indexOf(event.key.toUpperCase());
      if (position >= 0) choose(position);
    }
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [choose, finished]);

  const unanswered = picks.filter((value) => value.length === 0).length;
  const isRight = solution !== null && same(chosen, solution.answers);

  function submit() {
    if (unanswered > 0 && !confirming) {
      setConfirming(true);
      return;
    }
    setFinished(true);
  }

  function optionState(choice: number): string {
    if (isExam || !isChecked) return chosen.includes(choice) ? "is-selected" : "";
    if (solution.answers.includes(choice)) return "is-correct";
    if (chosen.includes(choice)) return "is-wrong";
    return "is-muted";
  }

  return (
    <div className="practice" style={subjectStyle({ name: set.course })}>
      <header className="practice-top">
        <div className="container practice-top-inner">
          <Wordmark />
          <div className="practice-title">
            <span>{isExam ? "Làm như bài thi" : port ? set.course : "Ôn tập từng câu"}</span>
            <strong>{set.title}</strong>
          </div>
          {isExam && !finished && (
            <span className={secondsLeft <= 60 ? "countdown countdown-urgent" : "countdown"} role="timer" aria-live="off">
              <span className="countdown-dot" aria-hidden="true" />
              Còn {formatClock(secondsLeft)}
            </span>
          )}
          <Link className="btn btn-quiet btn-small" to={exitTo}>
            Thoát
          </Link>
        </div>
      </header>

      <main className="container practice-main" id="noi-dung">
        {finished ? (
          <Results set={set} picks={picks} solutions={solutions} graded={isExam} port={port} onRestart={restart} exitTo={exitTo} exitLabel={exitLabel} />
        ) : (
          <div className="practice-layout">
            <section className="question-sheet" aria-labelledby="question-text">
              <p className="question-count">
                Câu {index + 1} / {total}
                {question.multiple && <span className="question-multi">Chọn tất cả đáp án đúng</span>}
              </p>
              <h1 id="question-text" className="question-text" tabIndex={-1} ref={questionRef}>
                <RichText text={question.text} />
              </h1>
              <Figures images={question.images} label={`câu ${index + 1}`} />

              <div className="options" role={question.multiple ? "group" : "radiogroup"} aria-labelledby="question-text">
                {question.options.map((option, choice) => (
                  <button
                    key={choice}
                    type="button"
                    role={question.multiple ? "checkbox" : "radio"}
                    aria-checked={chosen.includes(choice)}
                    className={`option ${question.multiple ? "option-multi" : ""} ${optionState(choice)}`}
                    onClick={() => choose(choice)}
                    disabled={frozen}
                  >
                    <span className="option-bubble">{LETTERS[choice]}</span>
                    <span className="option-text">
                      <RichText text={option} />
                    </span>
                  </button>
                ))}
              </div>

              {!isExam && isChecked && (
                <div className={isRight ? "feedback is-correct" : "feedback is-wrong"} role="status">
                  <p className="feedback-title">{isRight ? "Chính xác" : `Chưa đúng. Đáp án đúng là ${lettersOf(solution.answers)}`}</p>
                  {solution.explanation && (
                    <p>
                      <RichText text={solution.explanation} />
                    </p>
                  )}
                </div>
              )}
              {trouble && (
                <div className="feedback is-wrong" role="alert">
                  <p>{trouble.text}</p>
                </div>
              )}

              <div className="question-actions">
                <button type="button" className="btn btn-secondary" onClick={() => goTo(index - 1)} disabled={index === 0}>
                  Câu trước
                </button>
                {!isExam && !isChecked && !trouble?.gone ? (
                  <Button type="button" loading={waiting} disabled={chosen.length === 0} onClick={() => void check()}>
                    Kiểm tra đáp án
                  </Button>
                ) : index < total - 1 ? (
                  <button type="button" className="btn btn-primary" onClick={() => goTo(index + 1)}>
                    Câu tiếp theo
                  </button>
                ) : (
                  <button type="button" className="btn btn-primary" onClick={() => (isExam ? submit() : setFinished(true))}>
                    {isExam ? "Nộp bài" : "Xem kết quả"}
                  </button>
                )}
              </div>
              <p className="keyboard-hint">Phím tắt: A, B, C, D để chọn phương án.</p>
            </section>

            <aside className="answer-panel" aria-label="Danh sách câu">
              <p className="answer-panel-title">Phiếu trả lời</p>
              <ol className="answer-grid">
                {set.questions.map((_, i) => {
                  const done = picks[i].length > 0;
                  const known = solutions[i];
                  const state = !done ? "" : !isExam && checked[i] && known ? (same(picks[i], known.answers) ? "is-correct" : "is-wrong") : "is-answered";
                  return (
                    <li key={i}>
                      <button
                        type="button"
                        className={`answer-cell ${state} ${i === index ? "is-current" : ""}`}
                        onClick={() => goTo(i)}
                        aria-label={`Câu ${i + 1}${done ? `, đã chọn ${lettersOf(picks[i])}` : ", chưa làm"}`}
                        aria-current={i === index ? "step" : undefined}
                      >
                        <span>{i + 1}</span>
                        <em>{done ? lettersOf(picks[i]).replace(/, /g, "") : ""}</em>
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
