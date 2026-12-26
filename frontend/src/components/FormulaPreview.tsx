import { useDeferredValue } from "react";

import { hasMath } from "../richText";
import RichText from "./RichText";

/** Bản xem trước của những ô có công thức, để người ra đề thấy ngay công thức viết đúng chưa. */
export default function FormulaPreview({ texts }: { texts: string[] }) {
  const shown = useDeferredValue(texts.filter(hasMath));
  if (shown.length === 0) return <p className="field-hint">Công thức viết giữa hai dấu $, ví dụ $x^2 + 1$. Dán được cả ảnh vào ô này.</p>;
  return (
    <div className="formula-preview" aria-label="Xem trước công thức">
      {shown.map((text, index) => (
        <p key={index}>
          <RichText text={text} />
        </p>
      ))}
    </div>
  );
}
