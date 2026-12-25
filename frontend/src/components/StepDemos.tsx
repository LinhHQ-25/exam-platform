import { useReveal } from "../useReveal";

// Ba hoạt ảnh nhỏ minh hoạ từng bước, chạy khi cuộn tới.
export function CreateClassDemo() {
  const { ref, visible } = useReveal<HTMLDivElement>(0.4);
  return (
    <div ref={ref} className={visible ? "demo demo-create is-playing" : "demo demo-create"} aria-hidden="true">
      <span className="demo-label">Tên lớp</span>
      <span className="demo-input">
        <span className="demo-typing">12A3</span>
      </span>
      <span className="demo-button">Tạo lớp</span>
      <span className="demo-code">
        Mã lớp <b>7K2Q9M</b>
      </span>
    </div>
  );
}

export function AnswerDemo() {
  const { ref, visible } = useReveal<HTMLDivElement>(0.4);
  const rows = [1, 3, 0, 2];
  return (
    <div ref={ref} className={visible ? "demo demo-answer is-playing" : "demo demo-answer"} aria-hidden="true">
      <span className="demo-q">Câu 4 / 20</span>
      {rows.map((mark, row) => (
        <span key={row} className="demo-row">
          <i>{row + 1}</i>
          {["A", "B", "C", "D"].map((letter, choice) => (
            <span
              key={letter}
              className={choice === mark ? "demo-bubble is-mark" : "demo-bubble"}
              style={{ animationDelay: `${400 + row * 450}ms` }}
            >
              {letter}
            </span>
          ))}
        </span>
      ))}
    </div>
  );
}

export function ScoreDemo() {
  const { ref, visible } = useReveal<HTMLDivElement>(0.4);
  const bars = [
    { label: "0-4", value: 8 },
    { label: "5-6", value: 22 },
    { label: "7-8", value: 46 },
    { label: "9-10", value: 30 },
  ];
  return (
    <div ref={ref} className={visible ? "demo demo-score is-playing" : "demo demo-score"} aria-hidden="true">
      <span className="demo-q">Phổ điểm lớp 12A3</span>
      <div className="demo-bars">
        {bars.map((bar, index) => (
          <span key={bar.label} className="demo-bar">
            <span className="demo-bar-fill" style={{ height: `${bar.value * 2}%`, animationDelay: `${300 + index * 200}ms` }} />
            <em>{bar.label}</em>
          </span>
        ))}
      </div>
    </div>
  );
}
