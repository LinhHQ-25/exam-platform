import { useState, type FormEvent } from "react";

import { api, ApiError, errorText } from "../api";
import type { RecoveryCodes, SecondFactorSetup, SecondFactorStatus } from "../api-types";
import { dateTime } from "../lms";
import { useLoad } from "../useLoad";
import Button from "./Button";
import CodeInput from "./CodeInput";
import CopyButton from "./CopyButton";
import { PasswordField, TextField } from "./Field";
import Modal from "./Modal";
import PageLoading from "./PageLoading";
import QrCode from "./quick/QrCode";

type Step = { at: "idle" } | { at: "password" } | { at: "scan"; setup: SecondFactorSetup } | { at: "saved"; codes: string[] } | { at: "off" };

const TITLES: Record<Step["at"], string> = {
  idle: "",
  password: "Bật xác thực hai lớp",
  scan: "Quét mã bằng điện thoại",
  saved: "Lưu các mã khôi phục",
  off: "Tắt xác thực hai lớp",
};

/** Bật hoặc tắt bước nhập mã từ ứng dụng xác thực khi đăng nhập. */
export default function SecondFactorPanel({ onChanged }: { onChanged: () => void }) {
  const { data: status, error, reload } = useLoad(() => api<SecondFactorStatus>("/account/second-factor"));
  const [step, setStep] = useState<Step>({ at: "idle" });
  const [password, setPassword] = useState("");
  const [code, setCode] = useState("");
  const [errors, setErrors] = useState<{ password?: string; code?: string }>({});
  const [busy, setBusy] = useState(false);

  function close() {
    setStep({ at: "idle" });
    setPassword("");
    setCode("");
    setErrors({});
  }

  async function run(action: () => Promise<void>) {
    setBusy(true);
    setErrors({});
    try {
      await action();
    } catch (caught) {
      const wrongPassword = caught instanceof ApiError && caught.message === "Mật khẩu không đúng";
      setErrors(wrongPassword || step.at === "password" ? { password: errorText(caught) } : { code: errorText(caught) });
    } finally {
      setBusy(false);
    }
  }

  const start = (event: FormEvent) => {
    event.preventDefault();
    if (!password) return setErrors({ password: "Nhập mật khẩu." });
    void run(async () => {
      const setup = await api<SecondFactorSetup>("/account/second-factor/setup", { json: { password } });
      setPassword("");
      setStep({ at: "scan", setup });
    });
  };

  const turnOn = (event: FormEvent | null, given = code) => {
    event?.preventDefault();
    if (given.length !== 6) return setErrors({ code: "Nhập sáu số đang hiện trong ứng dụng." });
    void run(async () => {
      const { codes } = await api<RecoveryCodes>("/account/second-factor/confirm", { json: { code: given } });
      setCode("");
      setStep({ at: "saved", codes });
      await reload();
      onChanged();
    });
  };

  const turnOff = (event: FormEvent) => {
    event.preventDefault();
    if (!password) return setErrors({ password: "Nhập mật khẩu." });
    if (!code.trim()) return setErrors({ code: "Nhập mã trong ứng dụng, hoặc một mã khôi phục." });
    void run(async () => {
      await api("/account/second-factor/disable", { json: { password, code } });
      close();
      await reload();
    });
  };

  return (
    <section className="panel" aria-labelledby="hai-lop">
      <h2 id="hai-lop" className="panel-title">
        Xác thực hai lớp
      </h2>
      {error ? (
        <p className="panel-empty">{error.message}</p>
      ) : !status ? (
        <PageLoading inline />
      ) : status.enabled ? (
        <>
          <p>
            <span className="status-pill status-done">Đang bật</span> {status.since && <span className="muted">từ {dateTime(status.since)}</span>}
          </p>
          <p className="filter-hint">
            Còn {status.recovery_left} mã khôi phục.
            {status.recovery_left <= 2 && " Tắt rồi bật lại để lấy bộ mã mới."}
          </p>
          <div className="form-actions">
            <button type="button" className="btn btn-secondary btn-small" onClick={() => setStep({ at: "off" })}>
              Tắt
            </button>
          </div>
        </>
      ) : (
        <>
          <p className="filter-hint">Khi đăng nhập phải nhập thêm mã trên điện thoại, nên người khác biết mật khẩu cũng không vào được. Nên bật nếu bạn chấm điểm hoặc quản trị.</p>
          <div className="form-actions">
            <button type="button" className="btn btn-secondary btn-small" onClick={() => setStep({ at: "password" })}>
              Bật xác thực hai lớp
            </button>
          </div>
        </>
      )}

      <Modal open={step.at !== "idle"} title={TITLES[step.at]} sticky onClose={close}>
        {step.at === "password" && (
          <form className="assign-form" onSubmit={start} noValidate>
            <p>Cần một ứng dụng xác thực trên điện thoại, như Google Authenticator hoặc Microsoft Authenticator.</p>
            <PasswordField label="Mật khẩu hiện tại" autoComplete="current-password" autoFocus value={password} onChange={(event) => setPassword(event.target.value)} error={errors.password} />
            <div className="form-actions form-actions-end">
              <button type="button" className="btn btn-quiet" onClick={close}>
                Huỷ
              </button>
              <Button type="submit" loading={busy}>
                Tiếp tục
              </Button>
            </div>
          </form>
        )}
        {step.at === "scan" && (
          <form className="assign-form" onSubmit={turnOn} noValidate>
            <div className="factor-scan">
              <QrCode text={step.setup.link} label="Mã QR cho ứng dụng xác thực" />
              <div>
                <p>Mở Google Authenticator hoặc ứng dụng xác thực khác, chọn thêm tài khoản rồi quét mã này.</p>
                <p className="filter-hint">
                  Đang dùng chính điện thoại này? Nhập tay khoá: <code>{step.setup.secret.match(/.{1,4}/g)?.join(" ")}</code>
                </p>
              </div>
            </div>
            <CodeInput
              label="Mã đang hiện trong ứng dụng"
              numeric
              value={code}
              error={errors.code}
              onChange={(next) => {
                setCode(next);
                setErrors({});
                if (next.length === 6 && next !== code) turnOn(null, next);
              }}
            />
            <div className="form-actions form-actions-end">
              <button type="button" className="btn btn-quiet" onClick={close}>
                Huỷ
              </button>
              <Button type="submit" loading={busy}>
                Bật
              </Button>
            </div>
          </form>
        )}
        {step.at === "saved" && (
          <div className="assign-form">
            <p>Đã bật. Mất điện thoại thì mỗi mã dưới đây đăng nhập được một lần. Các mã này chỉ hiện lúc này, hãy chép ra chỗ an toàn.</p>
            <ul className="recovery-codes">
              {step.codes.map((item) => (
                <li key={item}>{item}</li>
              ))}
            </ul>
            <div className="form-actions form-actions-end">
              <CopyButton text={step.codes.join("\n")} label="Sao chép các mã" />
              <Button type="button" onClick={close}>
                Tôi đã lưu
              </Button>
            </div>
          </div>
        )}
        {step.at === "off" && (
          <form className="assign-form" onSubmit={turnOff} noValidate>
            <PasswordField label="Mật khẩu hiện tại" autoComplete="current-password" value={password} onChange={(event) => setPassword(event.target.value)} error={errors.password} />
            <TextField
              label="Mã trong ứng dụng hoặc mã khôi phục"
              autoComplete="one-time-code"
              autoCapitalize="none"
              maxLength={20}
              value={code}
              onChange={(event) => setCode(event.target.value)}
              error={errors.code}
            />
            <div className="form-actions form-actions-end">
              <button type="button" className="btn btn-quiet" onClick={close}>
                Huỷ
              </button>
              <Button type="submit" className="btn-danger" loading={busy}>
                Tắt xác thực hai lớp
              </Button>
            </div>
          </form>
        )}
      </Modal>
    </section>
  );
}
