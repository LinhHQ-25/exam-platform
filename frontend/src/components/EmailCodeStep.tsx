import { useRef, useState, type FormEvent } from "react";

import { api, errorText } from "../api";
import Button from "./Button";
import CodeInput from "./CodeInput";
import ResendCode from "./ResendCode";

interface Props {
  email: string;
  /** Mật khẩu vừa đặt: máy chủ đối chiếu để chắc chắn không ai đăng ký đè trong lúc chờ mã. */
  password: string;
  onVerified: () => Promise<void>;
  onBack: () => void;
}

/** Bước cuối khi đăng ký, và khi đăng nhập bằng tài khoản chưa nhập mã. */
export default function EmailCodeStep({ email, password, onVerified, onBack }: Props) {
  const [code, setCode] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const inputRef = useRef<HTMLInputElement>(null);

  async function verify(given: string) {
    if (given.length !== 6) return setError("Nhập đủ sáu số trong thư.");
    setBusy(true);
    setError("");
    try {
      await api("/auth/verify-email", { json: { email, code: given, password } });
      await onVerified();
    } catch (caught) {
      setError(errorText(caught, "Chưa xác nhận được. Thử lại."));
      setCode("");
      inputRef.current?.focus();
    } finally {
      setBusy(false);
    }
  }

  return (
    <form
      className="auth-form"
      onSubmit={(event: FormEvent) => {
        event.preventDefault();
        void verify(code);
      }}
      noValidate
    >
      <h1 className="page-title">Nhập mã trong thư</h1>
      <p className="page-intro">
        Mã sáu số vừa được gửi tới <b>{email}</b>, dùng được trong 15 phút.
      </p>
      <CodeInput
        ref={inputRef}
        label="Mã xác nhận"
        numeric
        value={code}
        error={error}
        onChange={(next) => {
          setCode(next);
          if (error) setError("");
          if (next.length === 6 && next !== code) void verify(next);
        }}
      />
      <Button type="submit" block loading={busy}>
        {busy ? "Đang kiểm tra" : "Xác nhận"}
      </Button>
      <ResendCode send={() => api("/auth/resend-code", { json: { email } })} />
      <p className="auth-switch">
        <button type="button" className="text-button" onClick={onBack}>
          Dùng email khác
        </button>
      </p>
    </form>
  );
}
