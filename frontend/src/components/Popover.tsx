import { useEffect, useId, useRef, useState, type ReactNode } from "react";

// Nút mở một bảng nhỏ (menu, thông báo); đóng khi bấm ra ngoài hoặc nhấn Esc.
export default function Popover({
  label,
  button,
  buttonClassName,
  align = "end",
  children,
}: {
  label: string;
  button: ReactNode;
  buttonClassName: string;
  align?: "start" | "end";
  children: (close: () => void) => ReactNode;
}) {
  const [open, setOpen] = useState(false);
  const rootRef = useRef<HTMLDivElement>(null);
  const buttonRef = useRef<HTMLButtonElement>(null);
  const panelId = useId();

  useEffect(() => {
    if (!open) return;
    function onPointer(event: PointerEvent) {
      if (!rootRef.current?.contains(event.target as Node)) setOpen(false);
    }
    function onKey(event: KeyboardEvent) {
      if (event.key === "Escape") {
        setOpen(false);
        buttonRef.current?.focus();
      }
    }
    document.addEventListener("pointerdown", onPointer);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("pointerdown", onPointer);
      document.removeEventListener("keydown", onKey);
    };
  }, [open]);

  return (
    <div className="popover" ref={rootRef}>
      <button
        ref={buttonRef}
        type="button"
        className={buttonClassName}
        aria-label={label}
        aria-expanded={open}
        aria-controls={panelId}
        onClick={() => setOpen((value) => !value)}
      >
        {button}
      </button>
      {open && (
        <div id={panelId} className={`popover-panel popover-${align}`}>
          {children(() => setOpen(false))}
        </div>
      )}
    </div>
  );
}
