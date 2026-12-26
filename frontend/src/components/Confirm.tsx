import { useState, type ReactNode } from "react";

import { errorText } from "../api";
import Button from "./Button";
import Modal from "./Modal";

export default function Confirm({
  open,
  title,
  children,
  action,
  busyLabel,
  danger = false,
  onConfirm,
  onClose,
}: {
  open: boolean;
  title: string;
  children: ReactNode;
  action: string;
  busyLabel: string;
  danger?: boolean;
  onConfirm: () => Promise<void>;
  onClose: () => void;
}) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  return (
    <Modal
      open={open}
      title={title}
      onClose={() => {
        setError("");
        onClose();
      }}
    >
      <div className="confirm-body">{children}</div>
      {error && (
        <div className="alert alert-danger" role="alert">
          {error}
        </div>
      )}
      <div className="form-actions form-actions-end">
        <button type="button" className="btn btn-quiet" onClick={onClose}>
          Huỷ
        </button>
        <Button
          type="button"
          className={danger ? "btn-danger" : ""}
          loading={busy}
          onClick={async () => {
            setBusy(true);
            setError("");
            try {
              await onConfirm();
            } catch (caught) {
              setError(errorText(caught, "Không thực hiện được. Thử lại."));
            } finally {
              setBusy(false);
            }
          }}
        >
          {busy ? busyLabel : action}
        </Button>
      </div>
    </Modal>
  );
}
