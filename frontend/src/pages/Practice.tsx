import { useCallback, useEffect, useRef, useState } from "react";
import { Link, useParams } from "react-router-dom";

import { subjectStyle } from "../components/ElementTile";
import PageLoading from "../components/PageLoading";
import Wordmark from "../components/Wordmark";
import Spread, { bucketOf } from "../components/home/Spread";
import { LETTERS, reviewApi, siteApi, type SampleDetail, type SampleResult } from "../lms";
import { useDocumentTitle } from "../useDocumentTitle";
import { useLoad } from "../useLoad";
import NotFoundPage from "./NotFound";
import RichText from "../components/RichText";
import Figures from "../components/Figures";
import PageProblem from "../components/PageProblem";
import EmptyState from "../components/EmptyState";

type Picks = number[][];

type PracticeSet = Pick<SampleDetail, "title" | "course" | "minutes"> & {
  questions: (SampleDetail["questions"][number] & { images?: string[] })[];
  /** Có khi đây là đề mẫu công khai: nộp xong thì xem được phổ điểm của mọi người. */
  slug?: string;
};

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
  graded,
  onRestart,
  exitTo,
  exitLabel,
}: {
  set: PracticeSet;
  picks: Picks;
  graded: boolean;
  onRestart: () => void;
  exitTo: string;
  exitLabel: string;
}) {
  const correct = set.questions.filter((question, index) => same(picks[index], question.answers)).length;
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
            Điểm quy đổi thang 10: {formatScore(correct, set.questions.length)}. {set.slug && graded ? "Chỉ điểm số được lưu, không kèm tên hay địa chỉ của bạn." : "Lượt ôn này không được lưu lại."}
          </p>
          {result && <Spread mine={bucketOf(Number(result.score10))} counts={result.spread} />}
          <div className="results-actions">
            <button type="button" className="btn btn-primary" onClick={onRestart}>
              Làm lại
            </button>
            <Link className="btn btn-secondary" to={exitTo}>
              {exitLabel}
            </Link>
          </div>
        </div>
      </div>

      <ol className="review">
        {set.questions.map((question, index) => {
          const chosen = picks[index];
          const isCorrect = same(chosen, question.answers);
          return (
            <li key={index} className={isCorrect ? "review-item is-correct" : "review-item is-wrong"}>
              <p className="review-question">
                <span className="review-badge">{isCorrect ? "Đúng" : chosen.length === 0 ? "Bỏ trống" : "Sai"}</span>
                Câu {index + 1}. <RichText text={question.text} />
              </p>
              <Figures images={question.images} label={`câu ${index + 1}`} />
              <p className="review-answer">
                {chosen.length > 0 && !isCorrect && <>Bạn chọn {lettersOf(chosen)}. </>}
                Đáp án đúng: <RichText text={question.answers.map((answer) => `${LETTERS[answer]}. ${question.options[answer]}`).join("; ")} />
              </p>
              {question.explanation && (
                <p className="review-explanation">
                  <RichText text={question.explanation} />
                </p>
              )}
            </li>
          );
        })}
      </ol>
    </div>
  );
}

export function PracticeRunner({
  set,
  mode,
  exitTo,
  exitLabel,
}: {
  set: PracticeSet;
  mode: "on-tap" | "kiem-tra";
  exitTo: string;
  exitLabel: string;
}) {
  const isExam = mode === "kiem-tra";
  useDocumentTitle(`${isExam ? "Làm thử" : "Ôn tập"}: ${set.title}`);
  const total = set.questions.length;
  const [index, setIndex] = useState(0);
  const [picks, setPicks] = useState<Picks>(() => set.questions.map(() => []));
  const [checked, setChecked] = useState<boolean[]>(() => Array(total).fill(false));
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
  const multiple = question.answers.length > 1;
  const isChecked = checked[index];
  const chosen = picks[index];

  const choose = useCallback(
    (choice: number) => {
      if (!isExam && checked[index]) return;
      if (choice >= set.questions[index].options.length) return;
      const many = set.questions[index].answers.length > 1;
      setPicks((current) =>
        current.map((value, i) => {
          if (i !== index) return value;
          if (!many) return [choice];
          return value.includes(choice) ? value.filter((item) => item !== choice) : [...value, choice];
        }),
      );
    },
    [checked, index, isExam, set],
  );

  function goTo(next: number) {
    setIndex(next);
    setConfirming(false);
    requestAnimationFrame(() => questionRef.current?.focus());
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
  const isRight = same(chosen, question.answers);

  function submit() {
    if (unanswered > 0 && !confirming) {
      setConfirming(true);
      return;
    }
    setFinished(true);
  }

  function optionState(choice: number): string {
    if (isExam || !isChecked) return chosen.includes(choice) ? "is-selected" : "";
    if (question.answers.includes(choice)) return "is-correct";
    if (chosen.includes(choice)) return "is-wrong";
    return "is-muted";
  }

  return (
    <div className="practice" style={subjectStyle({ name: set.course })}>
      <header className="practice-top">
        <div className="container practice-top-inner">
          <Wordmark />
          <div className="practice-title">
            <span>{isExam ? "Làm như bài thi" : "Ôn tập từng câu"}</span>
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
          <Results set={set} picks={picks} graded={isExam} onRestart={restart} exitTo={exitTo} exitLabel={exitLabel} />
        ) : (
          <div className="practice-layout">
            <section className="question-sheet" aria-labelledby="question-text">
              <p className="question-count">
                Câu {index + 1} / {total}
                {multiple && <span className="question-multi">Chọn tất cả đáp án đúng</span>}
              </p>
              <h1 id="question-text" className="question-text" tabIndex={-1} ref={questionRef}>
                {question.text}
              </h1>

              <div className="options" role={multiple ? "group" : "radiogroup"} aria-labelledby="question-text">
                {question.options.map((option, choice) => (
                  <button
                    key={choice}
                    type="button"
                    role={multiple ? "checkbox" : "radio"}
                    aria-checked={chosen.includes(choice)}
                    className={`option ${multiple ? "option-multi" : ""} ${optionState(choice)}`}
                    onClick={() => choose(choice)}
                    disabled={!isExam && isChecked}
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
                  <p className="feedback-title">
                    {isRight ? "Chính xác" : `Chưa đúng. Đáp án đúng là ${lettersOf(question.answers)}`}
                  </p>
                  {question.explanation && (
                    <p>
                      <RichText text={question.explanation} />
                    </p>
                  )}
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
                    disabled={chosen.length === 0}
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
              <p className="keyboard-hint">Phím tắt: A, B, C, D để chọn phương án.</p>
            </section>

            <aside className="answer-panel" aria-label="Danh sách câu">
              <p className="answer-panel-title">Phiếu trả lời</p>
              <ol className="answer-grid">
                {set.questions.map((item, i) => {
                  const done = picks[i].length > 0;
                  const state = !done
                    ? ""
                    : !isExam && checked[i]
                      ? same(picks[i], item.answers)
                        ? "is-correct"
                        : "is-wrong"
                      : "is-answered";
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

export function DemoPracticePage() {
  const { id, mode } = useParams();
  const { data: set, error, loading, reload } = useLoad(() => siteApi.sample(id ?? ""), [id]);
  if (mode !== "on-tap" && mode !== "kiem-tra") return <NotFoundPage />;
  if (loading) return <PageLoading />;
  if (error && error.status !== 404) return <PageProblem error={error} onRetry={() => void reload()} />;
  if (!set) return <NotFoundPage />;
  return <PracticeRunner key={`${set.slug}-${mode}`} set={set} mode={mode} exitTo="/thi-thu" exitLabel="Về trang Làm thử" />;
}

export function ReviewPracticePage() {
  const { id, mode } = useParams();
  const assignmentId = Number(id);
  const { data, error, loading, reload } = useLoad(() => reviewApi.get(assignmentId), [assignmentId]);
  if (mode !== "on-tap" && mode !== "kiem-tra") return <NotFoundPage />;
  if (loading) return <PageLoading />;
  if (error || !data) return <PageProblem error={error} onRetry={() => void reload()} />;
  const questions = data.questions
    .filter((question) => question.kind !== "essay" && question.choices.length > 1)
    .map((question) => ({
      text: question.content,
      images: question.images,
      options: question.choices.map((choice) => choice.content),
      answers: question.choices.flatMap((choice, index) => (choice.is_correct ? [index] : [])),
      explanation: question.explanation,
    }));
  if (questions.length === 0)
    return (
      <div className="page">
        <EmptyState title="Đề này chỉ có câu tự luận">
          Chế độ ôn tập chỉ chấm được câu trắc nghiệm. <Link to="/on-tap">Về danh sách ôn tập</Link>
        </EmptyState>
        <ol className="review">
          {data.questions.map((question, index) => (
            <li key={question.id} className="review-item">
              <p className="review-question">
                Câu {index + 1}. <RichText text={question.content} />
              </p>
              <Figures images={question.images} label={`câu ${index + 1}`} />
              {question.explanation && (
                <p className="review-explanation">
                  <b>Đáp án gợi ý: </b>
                  <RichText text={question.explanation} />
                </p>
              )}
            </li>
          ))}
        </ol>
      </div>
    );
  const set: PracticeSet = {
    title: data.title,
    course: data.course_name ?? data.class_name,
    minutes: Math.max(5, Math.round(questions.length * 1.2)),
    questions,
  };
  return <PracticeRunner key={`${data.assignment_id}-${mode}`} set={set} mode={mode} exitTo="/on-tap" exitLabel="Về danh sách ôn tập" />;
}
