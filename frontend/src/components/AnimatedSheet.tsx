import { useEffect, useState } from "react";

import { useReducedMotion } from "../useReducedMotion";

const LETTERS = ["A", "B", "C", "D"];
const ANSWERS = [1, 3, 0, 2, 2, 1, 3, 0, 1, 2];
const KEY = [1, 3, 0, 2, 1, 1, 3, 0, 1, 2];
const SCORE = KEY.filter((key, index) => key === ANSWERS[index]).length;

// Nhịp hoạt ảnh: tô 10 câu, nghỉ, chấm 10 câu, khoanh điểm, giữ rồi lặp lại.
const FILL_END = ANSWERS.length;
const GRADE_START = FILL_END + 2;
const GRADE_END = GRADE_START + ANSWERS.length;
const SCORE_AT = GRADE_END + 1;
const LOOP = SCORE_AT + 12;

function Tick() {
  return (
    <svg viewBox="0 0 24 24" className="pen-mark">
      <path d="M4 13.5 9.5 19 20 6" />
    </svg>
  );
}

function Cross() {
  return (
    <svg viewBox="0 0 24 24" className="pen-mark">
      <path d="M6 6 18 18M18 6 6 18" />
    </svg>
  );
}

export default function AnimatedSheet({ compact = false }: { compact?: boolean }) {
  const reduced = useReducedMotion();
  const [step, setStep] = useState(LOOP - 1);

  useEffect(() => {
    if (reduced) {
      setStep(LOOP - 1);
      return;
    }
    setStep(0);
    const timer = window.setInterval(() => setStep((current) => (current + 1) % LOOP), 360);
    return () => window.clearInterval(timer);
  }, [reduced]);

  const filled = Math.min(step, FILL_END);
  const graded = Math.max(0, Math.min(step - GRADE_START, ANSWERS.length));
  const showScore = step >= SCORE_AT;

  return (
    <div className={compact ? "paper paper-compact" : "paper"} aria-hidden="true">
      <div className="paper-head">
        <span>Phiếu trả lời</span>
        <span>Mã đề 101</span>
      </div>
      <div className="paper-grid">
        <div className="paper-row paper-letters">
          <span />
          {LETTERS.map((letter) => (
            <span key={letter}>{letter}</span>
          ))}
          <span />
        </div>
        {ANSWERS.map((answer, row) => (
          <div className="paper-row" key={row}>
            <span className="paper-number">{row + 1}</span>
            {LETTERS.map((letter, choice) => (
              <span
                key={letter}
                className={row < filled && answer === choice ? "bubble bubble-filled" : "bubble"}
              />
            ))}
            <span className="paper-mark">{row < graded && (answer === KEY[row] ? <Tick /> : <Cross />)}</span>
          </div>
        ))}
      </div>
      <div className={showScore ? "paper-score is-visible" : "paper-score"}>
        <svg viewBox="0 0 120 80" className="paper-score-ring">
          <path d="M60 6C28 4 8 22 9 41c1 21 26 34 55 33 30-1 49-17 47-36C109 18 88 7 57 9" />
        </svg>
        <span className="paper-score-value">{SCORE}</span>
      </div>
    </div>
  );
}
