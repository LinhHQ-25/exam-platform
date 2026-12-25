import type { CSSProperties } from "react";

import type { Subject } from "../data/library";

export function subjectStyle(subject: Subject): CSSProperties {
  return { "--subject": subject.color, "--subject-tint": subject.tint } as CSSProperties;
}

// Ô môn học trình bày như một ô nguyên tố trong bảng tuần hoàn.
export default function ElementTile({
  subject,
  count,
  size = "md",
}: {
  subject: Subject;
  count?: number;
  size?: "sm" | "md" | "lg";
}) {
  return (
    <span className={`element element-${size}`} style={subjectStyle(subject)} aria-hidden="true">
      {count !== undefined && <span className="element-number">{count}</span>}
      <span className="element-symbol">{subject.symbol}</span>
      {size !== "sm" && <span className="element-name">{subject.name}</span>}
    </span>
  );
}
