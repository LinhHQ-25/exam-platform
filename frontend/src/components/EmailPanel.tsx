import { useState, type FormEvent } from "react";

import { api, ApiError, EMAIL_PATTERN, errorText, type User } from "../api";
import { siteApi } from "../lms";
import { useLoad } from "../useLoad";
import Button from "./Button";
import CodeInput from "./CodeInput";
import { PasswordField, TextField } from "./Field";
import Modal from "./Modal";
import ResendCode from "./ResendCode";

type Step = { at: "idle" } | { at: "new" } | { at: "code"; purpose: "verify" | "change"; email: string; password: string };

/** Email đăng nhập: đã xác nhận chưa, và đổi sang địa chỉ khác. */
export default function EmailPanel({ user, onChanged }: { user: User; onChanged: (user: User) => void }) {
  const { data: site } = useLoad(() => siteApi.info());
  const [step, setStep] = useState<Step>({ at: "idle" });
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [code, setCode] = useState("");
  const [errors, setErrors] = useState<{ email?: string; password?: string; code?: string; form?: string }>({});
  const [note, setNote] = useState("");
  const [busy, setBusy] = useState(false);

  function close() {
    setStep({ at: "idle" });
    setPassword("");
    setCode("");
    setErrors({});
  }

  const ask = (purpose: "verify" | "change", to: string, secret: string) =>
    purpose === "verify" ? api("/account/email/verify", { method: "POST" }) : api<User>("/account/email", { json: { email: to, password: secret } });

  async function verifyCurrent() {
    setBusy(true);
    setNote("");
    try {
      await ask("verify", user.email, "");
      setStep({ at: "code", purpose: "verify", email: user.email, password: "" });
    } catch (caught) {
      setNote(errorText(caught));
    } finally {
      setBusy(false);
    }
  }

  async function change(event: FormEvent) {
    event.preventDefault();
    const next = {
      email: EMAIL_PATTERN.test(email.trim()) ? undefined : "Nhập địa chỉ email mới.",
      password: password ? undefined : "Nhập mật khẩu hiện tại.",
    };
    setErrors(next);
    if (next.email || next.password) return;
    setBusy(true);
    try {
      const updated = await api<User>("/account/email", { json: { email: email.trim(), password } });
      if (updated.email !== user.email) {
        onChanged(updated);
        setNote("Đã đổi email.");
        close();
      } else setStep({ at: "code", purpose: "change", email: email.trim(), password });
    } catch (caught) {
      if (caught instanceof ApiError && caught.status === 400) setErrors({ password: caught.message });
      else setErrors({ email: errorText(caught) });
    } finally {
      setBusy(false);
    }
  }

  async function confirm(event: FormEvent | null, given = code) {
    event?.preventDefault();
    if (step.at !== "code") return;
    if (given.length !== 6) return setErrors({ code: "Nhập đủ sáu số trong thư." });
    setBusy(true);
    try {
      onChanged(await api<User>("/account/email/confirm", { json: { purpose: step.purpose, code: given } }));
      setNote(step.purpose === "verify" ? "Đã xác nhận email." : "Đã đổi email. Lần sau đăng nhập bằng địa chỉ mới.");
      close();
    } catch (caught) {
      setErrors({ code: errorText(caught) });
      setCode("");
    } finally {
      setBusy(false);
    }
  }

  return (
    <section className="panel" aria-labelledby="email-dang-nhap">
      <h2 id="email-dang-nhap" className="panel-title">
        Email đăng nhập
      </h2>
      <p className="account-email">
        <b>{user.email}</b>
        {user.email_verified_at ? (
          <span className="status-pill status-done">Đã xác nhận</span>
        ) : (
          site?.mail && <span className="status-pill status-warn">Chưa xác nhận</span>
        )}
      </p>
      <p className="filter-hint">
        {!site?.mail
          ? "Dùng để đăng nhập."
          : user.email_verified_at
            ? "Dùng để đăng nhập và nhận mã khi quên mật khẩu."
            : "Xác nhận để chắc chắn bạn nhận được mã khi quên mật khẩu."}
      </p>
      <div className="form-actions">
        {!user.email_verified_at && site?.mail && (
          <Button type="button" className="btn-small" loading={busy && step.at === "idle"} onClick={() => void verifyCurrent()}>
            Gửi mã xác nhận
          </Button>
        )}
        <button type="button" className="btn btn-secondary btn-small" onClick={() => setStep({ at: "new" })}>
          Đổi email
        </button>
        <p className="form-status" role="status">
          {note}
        </p>
      </div>
      <Modal open={step.at !== "idle"} title={step.at === "code" ? "Nhập mã trong thư" : "Đổi email đăng nhập"} sticky onClose={close}>
        {step.at === "new" && (
          <form className="assign-form" onSubmit={change} noValidate>
            <TextField label="Email mới" type="email" autoComplete="email" value={email} onChange={(event) => setEmail(event.target.value)} error={errors.email} />
            <PasswordField label="Mật khẩu hiện tại" autoComplete="current-password" value={password} onChange={(event) => setPassword(event.target.value)} error={errors.password} />
            <div className="form-actions form-actions-end">
              <button type="button" className="btn btn-quiet" onClick={close}>
                Huỷ
              </button>
              <Button type="submit" loading={busy}>
                {site?.mail ? "Gửi mã tới email mới" : "Đổi email"}
              </Button>
            </div>
          </form>
        )}
        {step.at === "code" && (
          <form className="assign-form" onSubmit={(event) => void confirm(event)} noValidate>
            <p>
              Mã sáu số vừa được gửi tới <b>{step.email}</b>, dùng được trong 15 phút.
            </p>
            <CodeInput
              label="Mã xác nhận"
              numeric
              value={code}
              error={errors.code}
              onChange={(next) => {
                setCode(next);
                setErrors({});
                if (next.length === 6 && next !== code) void confirm(null, next);
              }}
            />
            <ResendCode send={() => ask(step.purpose, step.email, step.password)} />
            <div className="form-actions form-actions-end">
              <button type="button" className="btn btn-quiet" onClick={close}>
                Huỷ
              </button>
              <Button type="submit" loading={busy}>
                Xác nhận
              </Button>
            </div>
          </form>
        )}
      </Modal>
    </section>
  );
}
