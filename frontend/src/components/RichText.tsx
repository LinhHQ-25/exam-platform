import { memo, useEffect, useMemo, useState } from "react";

import { splitMath } from "../richText";

type Draw = typeof import("../formulas").draw;
let drawer: Draw | null = null;
let loading: Promise<void> | null = null;

function load(): Promise<void> {
  loading ??= import("../formulas").then(
    (module) => {
      drawer = module.draw;
    },
    () => {
      loading = null; // mất mạng giữa chừng: lần hiện sau thử tải lại
    },
  );
  return loading;
}

/** Chữ của câu hỏi, phương án hay lời giải; phần nằm giữa hai dấu $ được vẽ thành công thức. */
function RichText({ text }: { text: string }) {
  const parts = useMemo(() => splitMath(text), [text]);
  const math = parts.some((part) => part.kind === "math");
  const [ready, setReady] = useState(drawer !== null);

  useEffect(() => {
    if (!math || drawer) return;
    let active = true;
    void load().then(() => active && setReady(drawer !== null));
    return () => {
      active = false;
    };
  }, [math]);

  if (!math) return <>{text}</>;
  return (
    <>
      {parts.map((part, index) => {
        if (part.kind === "text") return <span key={index}>{part.text}</span>;
        const html = (ready || drawer) && drawer ? drawer(part.text, part.block) : null;
        // KaTeX tự thoát mọi ký tự HTML trong công thức nên chèn thẳng kết quả là an toàn.
        return html ? (
          <span key={index} className={part.block ? "formula is-block" : "formula"} dangerouslySetInnerHTML={{ __html: html }} />
        ) : (
          <span key={index} className="formula-raw">
            {part.raw}
          </span>
        );
      })}
    </>
  );
}

export default memo(RichText);
