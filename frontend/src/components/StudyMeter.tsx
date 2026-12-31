import type { ReactNode } from "react";

import { share } from "../practice";

/** Thanh hai phần trên nền xám. Ý nghĩa từng phần luôn được viết thành chữ ngay bên dưới, không phải đoán theo màu. */
export function TwoPartBar({ first, second, total, tone }: { first: number; second: number; total: number; tone: "wrong" | "hidden" }) {
  return (
    <span className="study-bar" aria-hidden="true">
      <span className="study-bar-main" style={{ width: `${share(first, total)}%` }} />
      <span className={`study-bar-${tone}`} style={{ width: `${share(second, total)}%` }} />
    </span>
  );
}

/** Tiến độ ôn của sinh viên: đã đúng, còn sai và chưa làm. */
export default function StudyMeter({ done, wrong, total, children }: { done: number; wrong: number; total: number; children?: ReactNode }) {
  return (
    <div className="study-meter">
      <TwoPartBar first={done - wrong} second={wrong} total={total} tone="wrong" />
      <p>
        {done === 0 ? `Chưa ôn, có ${total} câu` : `Đã ôn ${done}/${total} câu`}
        {wrong > 0 && (
          <>
            , <b>{wrong} câu còn sai</b>
          </>
        )}
        {children}
      </p>
    </div>
  );
}
