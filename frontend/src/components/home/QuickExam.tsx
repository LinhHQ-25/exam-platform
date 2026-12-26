import { Check, X } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { Link } from "react-router-dom";

import { siteApi, type SampleDetail, type SampleResult } from "../../lms";
import { useLoad } from "../../useLoad";
import { ScoreSlip } from "../Bubbles";
import Chalk from "../Chalk";
import Petals from "./Petals";
import Spread, { bucketOf } from "./Spread";

const SECONDS = 60;

/** Năm câu một đáp án đầu tiên của đề, kèm vị trí gốc để máy chủ chấm đúng câu. */
function quickQuestions(set: SampleDetail) {
  return set.questions
    .map((question, position) => ({ ...question, position }))
    .filter((question) => question.answers.length === 1)
    .slice(0, 5);
}

type State = "ready" | "running" | "done";

/** Bài thi 60 giây ở trang Làm thử: mỗi giây trôi qua một ô thời gian được tô kín. */
export default function QuickExam({ slug }: { slug: string }) {
  const { data: set } = useLoad(() => siteApi.sample(slug), [slug]);
  if (!set) return <div className="quick" aria-busy="true" />;
  return <Run set={set} />;
}

function Run({ set }: { set: SampleDetail }) {
  const [questions] = useState(() => quickQuestions(set));
  const [result, setResult] = useState<SampleResult | null>(null);
  const [state, setState] = useState<State>("ready");
  const [index, setIndex] = useState(0);
  const [picks, setPicks] = useState<(number | null)[]>([]);
  const [left, setLeft] = useState(SECONDS);
  const deadline = useRef(0);
  const advance = useRef(0);
  const headRef = useRef<HTMLHeadingElement>(null);

  useEffect(() => {
    if (state !== "running") return;
    const timer = window.setInterval(() => {
      const remaining = Math.max(0, Math.ceil((deadline.current - Date.now()) / 1000));
      setLeft(remaining);
      if (remaining === 0) setState("done");
    }, 200);
    return () => window.clearInterval(timer);
  }, [state]);

  useEffect(() => () => window.clearTimeout(advance.current), []);

  useEffect(() => {
    if (state !== "done") return;
    headRef.current?.focus({ preventScroll: true });
    const chosen = questions.map((question, index) => [question.position, picks[index] === null ? [] : [picks[index]]]);
    siteApi
      .finish(set.slug, { quick: true, picks: Object.fromEntries(chosen) })
      .then(setResult)
      .catch(() => undefined); // Không có phổ điểm thì vẫn xem được kết quả.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [state]);

  function start() {
    window.clearTimeout(advance.current);
    deadline.current = Date.now() + SECONDS * 1000;
    setPicks(questions.map(() => null));
    setIndex(0);
    setLeft(SECONDS);
    setResult(null);
    setState("running");
  }

  function choose(option: number) {
    setPicks((list) => list.map((value, position) => (position === index ? option : value)));
    window.clearTimeout(advance.current);
    advance.current = window.setTimeout(() => {
      if (index + 1 < questions.length) setIndex(index + 1);
      else setState("done");
    }, 550);
  }

  const question = questions[index];
  const correct = questions.filter((item, position) => picks[position] === item.answers[0]).length;
  const score = (correct / questions.length) * 10;
  const used = SECONDS - left;

  return (
    <div className={`quick quick-${state}`}>
      <div className="quick-side">
        <h1 id="thu-suc-title">
          Làm thử trong sáu mươi giây
          <Chalk />
        </h1>
        <p>Năm câu {set.course}, có đồng hồ và chấm điểm như khi thi thật. Không cần tài khoản; chỉ điểm số được lưu, không kèm tên bạn.</p>
        <div className="quick-time" role="timer" aria-label={`Còn ${left} giây`}>
          {Array.from({ length: SECONDS }, (_, second) => (
            <i key={second} className={state !== "ready" && second < used ? "is-filled" : undefined} />
          ))}
        </div>
        <p className="quick-left">
          <b>{left}</b> giây
        </p>
      </div>

      <div className="quick-sheet">
        {state === "ready" && (
          <div className="quick-ready">
            <p className="quick-question">Đồng hồ chạy ngay khi bạn bấm bắt đầu.</p>
            <dl className="quick-facts">
              <div>
                <dt>Đề thi</dt>
                <dd>{set.title}</dd>
              </div>
              <div>
                <dt>Hình thức</dt>
                <dd>{questions.length} câu trắc nghiệm một đáp án</dd>
              </div>
              <div>
                <dt>Chấm điểm</dt>
                <dd>Thang 10, so với những người đã làm thử</dd>
              </div>
            </dl>
            <button type="button" className="btn btn-primary btn-large" onClick={start}>
              Bắt đầu tính giờ
            </button>
          </div>
        )}
        {state === "running" && (
          <div key={index} className="quick-run">
            <p className="quick-meta">
              Câu {index + 1}/{questions.length}, {set.course}
            </p>
            <p className="quick-question">{question.text}</p>
            <ul className="quick-options">
              {question.options.map((option, position) => (
                <li key={option}>
                  <button type="button" className="quick-option" aria-pressed={picks[index] === position} onClick={() => choose(position)}>
                    <i>{"ABCDEF"[position]}</i>
                    <span>{option}</span>
                  </button>
                </li>
              ))}
            </ul>
          </div>
        )}
        {state === "done" && (
          <div className="quick-done">
            {correct >= 4 && <Petals mode="burst" />}
            <div className="quick-result">
              <h3 ref={headRef} tabIndex={-1}>
                Đúng {correct}/{questions.length} câu trong {used} giây
              </h3>
              <ScoreSlip score10={score} />
              {result && <Spread mine={bucketOf(score)} counts={result.spread} />}
            </div>
            <ol className="quick-review">
              {questions.map((item, position) => {
                const right = picks[position] === item.answers[0];
                return (
                  <li key={item.text} className={right ? "is-right" : "is-wrong"}>
                    {right ? <Check className="ic" aria-label="Đúng" /> : <X className="ic" aria-label="Sai" />}
                    <span>
                      {item.text}
                      <small>Đáp án: {item.options[item.answers[0]]}</small>
                    </span>
                  </li>
                );
              })}
            </ol>
            <div className="quick-actions">
              <button type="button" className="btn btn-primary" onClick={start}>
                Làm lại
              </button>
              <Link className="btn btn-secondary" to="/dang-ky">
                Đăng ký tài khoản
              </Link>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
