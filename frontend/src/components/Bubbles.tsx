// Hoạ tiết ô tô trên phiếu trả lời trắc nghiệm: dùng cho tiến độ và ô ghi điểm.

const DIGITS = ["không", "một", "hai", "ba", "bốn", "năm", "sáu", "bảy", "tám", "chín"];

function integerWords(value: number): string {
  if (value < 10) return DIGITS[value];
  if (value === 10) return "mười";
  return String(value);
}

/** Đọc điểm thang 10 thành chữ như giảng viên ghi trên bài thi: 8,5 → "Tám phẩy năm". */
export function scoreWords(score: number): string {
  const fixed = (Math.round(score * 100) / 100).toFixed(2).replace(/0+$/, "").replace(/\.$/, "");
  const [whole, fraction] = fixed.split(".");
  let text = integerWords(Number(whole));
  if (fraction) {
    const parts = fraction.split("").map((digit, index) => (index === 1 && digit === "5" ? "lăm" : DIGITS[Number(digit)]));
    text += ` phẩy ${parts.join(" ")}`;
  }
  return text.charAt(0).toUpperCase() + text.slice(1);
}

function formatScore(score: number): string {
  return (Math.round(score * 100) / 100).toString().replace(".", ",");
}

/** Hàng ô tròn, ô đã tô thể hiện phần đã hoàn thành. Quá nhiều ô thì chuyển sang thanh tiến độ. */
export function BubbleMeter({ value, total, max = 12, label }: { value: number; total: number; max?: number; label?: string }) {
  if (total <= 0) {
    return <span className="bubble-meter is-empty" aria-hidden="true" />;
  }
  if (total > max) {
    return (
      <span className="progress-track" role="img" aria-label={label ?? `${value}/${total}`}>
        <span className="progress-fill" style={{ width: `${Math.min(100, (value / total) * 100)}%` }} />
      </span>
    );
  }
  return (
    <span className="bubble-meter" role="img" aria-label={label ?? `${value}/${total}`}>
      {Array.from({ length: total }, (_, index) => (
        <i key={index} className={index < value ? "is-filled" : undefined} />
      ))}
    </span>
  );
}

/** Ô ghi điểm như trên tờ giấy thi: điểm bằng số và điểm bằng chữ. */
export function ScoreSlip({ score10, compact = false }: { score10: number | null; compact?: boolean }) {
  return (
    <div className={compact ? "score-slip is-compact" : "score-slip"}>
      <div>
        <small>Điểm bằng số</small>
        <b className={score10 === null ? "is-pending" : undefined}>{score10 === null ? "—" : formatScore(score10)}</b>
      </div>
      <div>
        <small>Điểm bằng chữ</small>
        <em className={score10 === null ? "is-pending" : undefined}>{score10 === null ? "Chờ chấm xong" : scoreWords(score10)}</em>
      </div>
    </div>
  );
}
