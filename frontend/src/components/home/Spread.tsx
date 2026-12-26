const LABELS = ["0–3", "4–5", "6–7", "8–9", "10"];

export function bucketOf(score: number): number {
  if (score < 4) return 0;
  if (score < 6) return 1;
  if (score < 8) return 2;
  return score < 10 ? 3 : 4;
}

/** Phổ điểm nhỏ của những lượt đã làm thử; cột được tô vàng là vị trí của người đang xem. */
export default function Spread({ mine, counts }: { mine: number; counts: number[] }) {
  const max = Math.max(1, ...counts);
  const total = counts.reduce((sum, count) => sum + count, 0);
  return (
    <div className="grade-spread">
      <small>{total === 1 ? "Bạn là người đầu tiên làm thử đề này" : `Vị trí của bạn trong ${total.toLocaleString("vi-VN")} lượt làm thử`}</small>
      <div>
        {LABELS.map((label, index) => (
          <span key={label} className={index === mine ? "is-mine" : undefined}>
            <i style={{ height: `${(counts[index] / max) * 70 + 6}px` }} title={`${counts[index]} lượt`} />
            {label}
          </span>
        ))}
      </div>
    </div>
  );
}
