import { useEffect, useId, useRef, type ReactNode } from "react";

export default function Modal({
  open,
  title,
  onClose,
  children,
  variant = "dialog",
  wide = false,
  sticky = false,
}: {
  open: boolean;
  title: string;
  onClose: () => void;
  children: ReactNode;
  variant?: "dialog" | "sheet";
  wide?: boolean;
  /** Trong hộp có biểu mẫu: bấm ra ngoài không đóng, để khỏi mất những gì đang nhập. */
  sticky?: boolean;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  const pressed = useRef<EventTarget | null>(null);
  const titleId = useId();

  useEffect(() => {
    const dialog = ref.current;
    if (!dialog) return;
    if (open && !dialog.open) dialog.showModal();
    if (!open && dialog.open) dialog.close();
  }, [open]);

  return (
    <dialog
      ref={ref}
      className={["modal", variant === "sheet" ? "modal-sheet" : "", wide ? "modal-wide" : ""].filter(Boolean).join(" ")}
      aria-labelledby={titleId}
      onCancel={(event) => {
        event.preventDefault();
        onClose();
      }}
      onPointerDown={(event) => {
        pressed.current = event.target;
      }}
      onClick={(event) => {
        // Bôi đen chữ trong ô rồi thả chuột ở ngoài cũng tính là bấm vào nền, nên phải xét cả chỗ bắt đầu bấm.
        if (!sticky && event.target === ref.current && pressed.current === ref.current) onClose();
      }}
    >
      {open && (
        <div className="modal-panel">
          <div className="modal-head">
            <h2 id={titleId}>{title}</h2>
            <button type="button" className="modal-close" onClick={onClose} aria-label="Đóng">
              <span aria-hidden="true">×</span>
            </button>
          </div>
          {children}
        </div>
      )}
    </dialog>
  );
}
