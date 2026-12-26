import { useRef, useState, type FormEvent } from "react";
import { Link, useLocation } from "react-router-dom";

import { api, ApiError, EMAIL_PATTERN } from "../api";
import { useAuth } from "../auth";
import AuthLayout from "../components/AuthLayout";
import Button from "../components/Button";
import EmailCodeStep from "../components/EmailCodeStep";
import { PasswordField, TextField } from "../components/Field";
import { useDocumentTitle } from "../useDocumentTitle";

interface Errors {
  email?: string;
  password?: string;
}

export default function LoginPage() {
  useDocumentTitle("Đăng nhập");
  const { login, notice, clearNotice } = useAuth();
  const location = useLocation(); // nhớ trang đang định vào, ví dụ đường dẫn mời vào lớp, kể cả khi phải đăng ký trước

  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [errors, setErrors] = useState<Errors>({});
  const [formError, setFormError] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [step, setStep] = useState<"password" | "otp" | "email">("password");
  const [otp, setOtp] = useState("");
  const [otpError, setOtpError] = useState("");
  const emailRef = useRef<HTMLInputElement>(null);
  const passwordRef = useRef<HTMLInputElement>(null);

  async function enter(otp = "") {
    setSubmitting(true);
    try {
      await login(email.trim(), password, otp);
      // Trang đăng nhập tự chuyển đi khi đã có người dùng, tới trang đang xem dở hoặc trang chính của từng vai trò.
    } catch (error) {
      setSubmitting(false);
      const code = error instanceof ApiError ? error.code : "";
      if (code === "second_factor_required") return setStep("otp");
      if (code === "second_factor_wrong") return setOtpError((error as ApiError).message);
      if (code === "email_unverified") {
        setStep("email");
        await api("/auth/resend-code", { json: { email: email.trim() } }).catch(() => undefined);
        return;
      }
      setStep("password");
      setFormError(error instanceof ApiError ? error.message : "Đăng nhập không thành công. Thử lại.");
    }
  }

  async function handleSubmit(event: FormEvent) {
    event.preventDefault();
    clearNotice();
    setFormError("");

    const next: Errors = {};
    if (!email.trim()) next.email = "Nhập email.";
    else if (!EMAIL_PATTERN.test(email.trim())) next.email = "Email chưa đúng định dạng, ví dụ ten@truong.edu.vn.";
    if (!password) next.password = "Nhập mật khẩu.";
    setErrors(next);
    if (next.email) return emailRef.current?.focus();
    if (next.password) return passwordRef.current?.focus();
    await enter();
  }

  const message = formError || notice;

  if (step === "email")
    return (
      <AuthLayout>
        <EmailCodeStep email={email.trim()} password={password} onVerified={() => enter()} onBack={() => setStep("password")} />
      </AuthLayout>
    );

  if (step === "otp")
    return (
      <AuthLayout>
        <form
          className="auth-form"
          noValidate
          onSubmit={(event) => {
            event.preventDefault();
            setOtpError("");
            if (otp.replace(/\s/g, "").length < 6) return setOtpError("Nhập mã sáu số, hoặc một mã khôi phục.");
            void enter(otp);
          }}
        >
          <h1 className="page-title">Xác thực hai lớp</h1>
          <p className="page-intro">Mở ứng dụng xác thực trên điện thoại và nhập mã đang hiện.</p>
          <TextField
            label="Mã xác thực"
            autoFocus
            autoComplete="one-time-code"
            autoCapitalize="none"
            maxLength={20}
            hint="Mất điện thoại? Nhập một mã khôi phục bạn đã lưu lúc bật."
            value={otp}
            onChange={(event) => {
              setOtpError("");
              setOtp(event.target.value);
            }}
            error={otpError}
          />
          <Button type="submit" block loading={submitting}>
            {submitting ? "Đang kiểm tra" : "Đăng nhập"}
          </Button>
          <p className="auth-switch">
            <button
              type="button"
              className="text-button"
              onClick={() => {
                setOtp("");
                setOtpError("");
                setStep("password");
              }}
            >
              Đăng nhập tài khoản khác
            </button>
          </p>
        </form>
      </AuthLayout>
    );

  return (
    <AuthLayout>
      <form className="auth-form" onSubmit={handleSubmit} noValidate>
        <h1 className="page-title">Đăng nhập</h1>
        <p className="page-intro">Dùng email bạn đã đăng ký.</p>

        {message && (
          <div className={formError ? "alert alert-danger" : "alert"} role="alert">
            {message}
          </div>
        )}

        <TextField
          ref={emailRef}
          label="Email"
          type="email"
          name="email"
          autoComplete="email"
          inputMode="email"
          value={email}
          onChange={(event) => setEmail(event.target.value)}
          error={errors.email}
        />
        <PasswordField
          ref={passwordRef}
          label="Mật khẩu"
          name="password"
          autoComplete="current-password"
          value={password}
          onChange={(event) => setPassword(event.target.value)}
          error={errors.password}
        />
        <Link className="auth-forgot" to="/quen-mat-khau">
          Quên mật khẩu?
        </Link>

        <Button type="submit" block loading={submitting}>
          {submitting ? "Đang đăng nhập" : "Đăng nhập"}
        </Button>

        <p className="auth-switch">
          Chưa có tài khoản?{" "}
          <Link to="/dang-ky" state={location.state}>
            Đăng ký
          </Link>. Có mã phòng? <Link to="/vao-thi">Vào thi bằng mã</Link>
        </p>
      </form>
    </AuthLayout>
  );
}
