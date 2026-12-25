import { useEffect, useState } from "react";

import { copyText } from "../classes";

export default function CopyButton({ text, label, className = "btn btn-secondary btn-small" }: { text: string; label: string; className?: string }) {
  const [state, setState] = useState<"idle" | "done" | "failed">("idle");

  useEffect(() => {
    if (state === "idle") return;
    const timer = window.setTimeout(() => setState("idle"), 2000);
    return () => window.clearTimeout(timer);
  }, [state]);

  return (
    <>
      <button type="button" className={className} onClick={async () => setState((await copyText(text)) ? "done" : "failed")}>
        {state === "done" ? "Đã sao chép" : label}
      </button>
      <span className="sr-only" role="status">
        {state === "done" ? "Đã sao chép" : state === "failed" ? "Không sao chép được, hãy chọn và sao chép thủ công" : ""}
      </span>
    </>
  );
}
