import type { CSSProperties } from "react";

import { abbreviate, toneOf, toneStyle } from "../tones";

export interface TileSubject {
  name: string;
  symbol?: string;
  color?: string;
  tint?: string;
}

export function subjectStyle(subject: TileSubject): CSSProperties {
  const tone = subject.color && subject.tint ? { color: subject.color, tint: subject.tint } : toneOf(subject.name);
  return toneStyle(tone);
}

// Ô màu viết tắt tên học phần, số ở góc là số lượng (câu hỏi, đề...).
export default function ElementTile({
  subject,
  count,
  size = "md",
}: {
  subject: TileSubject;
  count?: number;
  size?: "sm" | "md" | "lg";
}) {
  const symbol = subject.symbol ?? abbreviate(subject.name);
  return (
    <span className={`element element-${size}`} style={subjectStyle(subject)} aria-hidden="true">
      {count !== undefined && <span className="element-number">{count}</span>}
      <span className="element-symbol">{symbol}</span>
      {size === "lg" && subject.name !== symbol && <span className="element-name">{subject.name}</span>}
    </span>
  );
}
