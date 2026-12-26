import { useState, type FormEvent } from "react";
import { Link } from "react-router-dom";

import { api, ApiError, EMAIL_PATTERN, errorText } from "../api";
import AuthLayout from "../components/AuthLayout";
import Button from "../components/Button";
import CodeInput from "../components/CodeInput";
import { PasswordField, TextField } from "../components/Field";
import ResendCode from "../components/ResendCode";
import { siteApi } from "../lms";
import { useDocumentTitle } from "../useDocumentTitle";
import { useLoad } from "../useLoad";

const askCode = (email: string) => api("/auth/forgot-password", { json: { email } });

function NewPassword({ email, onDone, onBack }: { email: string; onDone: () => void; onBack: () => void }) {
  const [code, setCode] = useState("");
  const [password, setPassword] = useState("");
  const [again, setAgain] = useState("");
  const [errors, setErrors] = useState<{ code?: string; password?: string; again?: string; form?: string }>({});
  const [busy, setBusy] = useState(false);

  async function submit(event: FormEvent) {
    event.preventDefault();
    const next = {
      code: code.length !== 6 ? "Nhập đủ sáu số trong thư." : undefined,
      password: password.length < 8 ? "Mật khẩu cần ít nhất 8 ký tự." : undefined,
      again: password !== again ? "Hai lần nhập chưa giống nhau." : undefined,
    };
    setErrors(next);
    if (next.code || next.password || next.again) return;
    setBusy(true);
    try {
      await api("/auth/reset-password", { json: { email, code, new_password: password } });
      onDone();
    } catch (caught) {
      const problem = caught instanceof ApiError ? caught : null;
      if (problem?.code === "wrong_code") setErrors({ code: problem.message });
      else if (problem?.fields.new_password) setErrors({ password: problem.fields.new_password });
      else setErrors({ form: errorText(caught, "Chưa đổi được mật khẩu. Thử lại.") });
    } finally {
      setBusy(false);
    }
  }

  return (
    <form className="auth-form" onSubmit={submit} noValidate>
      <h1 className="page-title">Đặt mật khẩu mới</h1>
      <p className="page-intro">
        Nếu <b>{email}</b> đã có tài khoản, mã sáu số đang được gửi tới và dùng được trong 15 phút.
      </p>
      {errors.form && (
        <div className="alert alert-danger" role="alert">
          {errors.form}
        </div>
      )}
      <CodeInput label="Mã trong thư" numeric value={code} onChange={setCode} error={errors.code} />
      <PasswordField
        label="Mật khẩu mới"
        name="new-password"
        autoComplete="new-password"
        hint="Ít nhất 8 ký tự."
        value={password}
        onChange={(event) => setPassword(event.target.value)}
        error={errors.password}
      />
      <PasswordField
        label="Nhập lại mật khẩu mới"
        name="new-password-again"
        autoComplete="new-password"
        value={again}
        onChange={(event) => setAgain(event.target.value)}
        error={errors.again}
      />
      <Button type="submit" block loading={busy}>
        {busy ? "Đang đổi mật khẩu" : "Đổi mật khẩu"}
      </Button>
      <ResendCode send={() => askCode(email)} />
      <p className="auth-switch">
        <button type="button" className="text-button" onClick={onBack}>
          Dùng email khác
        </button>
      </p>
    </form>
  );
}

export default function ForgotPasswordPage() {
  useDocumentTitle("Quên mật khẩu");
  const { data: site } = useLoad(() => siteApi.info());
  const [step, setStep] = useState<"email" | "code" | "done">("email");
  const [email, setEmail] = useState("");
  const [error, setError] = useState("");
  const [problem, setProblem] = useState("");
  const [busy, setBusy] = useState(false);
  const off = site?.mail === false;

  async function submit(event: FormEvent) {
    event.preventDefault();
    setProblem("");
    if (!EMAIL_PATTERN.test(email.trim())) return setError("Nhập email bạn đã đăng ký, ví dụ ten@truong.edu.vn.");
    setError("");
    setBusy(true);
    try {
      await askCode(email.trim());
      setStep("code");
    } catch (caught) {
      setProblem(errorText(caught, "Chưa gửi được mã. Thử lại."));
    } finally {
      setBusy(false);
    }
  }

  return (
    <AuthLayout>
      {step === "code" ? (
        <NewPassword email={email.trim()} onDone={() => setStep("done")} onBack={() => setStep("email")} />
      ) : step === "done" ? (
        <div className="auth-form" role="status">
          <h1 className="page-title">Đã đổi mật khẩu</h1>
          <p className="page-intro">Mọi thiết bị đang đăng nhập đã được đăng xuất. Hãy đăng nhập lại bằng mật khẩu mới.</p>
          <Link className="btn btn-primary btn-block" to="/dang-nhap">
            Đăng nhập
          </Link>
        </div>
      ) : (
        <form className="auth-form" onSubmit={submit} noValidate>
          <h1 className="page-title">Quên mật khẩu</h1>
          <p className="page-intro">
            {off ? "Trang này chưa gửi được thư nên việc đặt lại mật khẩu do quản trị viên làm." : "Nhập email đã đăng ký để nhận mã đặt lại mật khẩu."}
          </p>
          {problem && (
            <div className="alert alert-danger" role="alert">
              {problem}
            </div>
          )}
          {off ? (
            <div className="alert" role="status">
              Liên hệ quản trị viên{site?.contact ? <> qua <a href={`mailto:${site.contact}`}>{site.contact}</a></> : ""} để nhận đường dẫn đặt lại mật khẩu.
            </div>
          ) : (
            <>
              <TextField
                label="Email"
                type="email"
                name="email"
                autoComplete="email"
                inputMode="email"
                value={email}
                onChange={(event) => setEmail(event.target.value)}
                error={error}
              />
              <Button type="submit" block loading={busy}>
                {busy ? "Đang gửi" : "Gửi mã"}
              </Button>
            </>
          )}
          <p className="auth-switch">
            Nhớ ra mật khẩu? <Link to="/dang-nhap">Đăng nhập</Link>
          </p>
        </form>
      )}
    </AuthLayout>
  );
}
