import { useRef, useState, type FormEvent } from "react";
import { Link, useLocation, useNavigate } from "react-router-dom";

import { ApiError, EMAIL_PATTERN } from "../api";
import { useAuth } from "../auth";
import AuthLayout from "../components/AuthLayout";
import Button from "../components/Button";
import { PasswordField, TextField } from "../components/Field";
import { useDocumentTitle } from "../useDocumentTitle";

interface Errors {
  email?: string;
  password?: string;
}

export default function LoginPage() {
  useDocumentTitle("Đăng nhập");
  const { login, notice, clearNotice } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();

  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [errors, setErrors] = useState<Errors>({});
  const [formError, setFormError] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const emailRef = useRef<HTMLInputElement>(null);
  const passwordRef = useRef<HTMLInputElement>(null);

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

    setSubmitting(true);
    try {
      await login(email.trim(), password);
      const from = (location.state as { from?: string } | null)?.from ?? "/tong-quan";
      navigate(from, { replace: true });
    } catch (error) {
      setFormError(error instanceof ApiError ? error.message : "Đăng nhập không thành công. Thử lại.");
      setSubmitting(false);
    }
  }

  const message = formError || notice;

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
          Chưa có tài khoản? <Link to="/dang-ky">Đăng ký</Link>
        </p>
      </form>
    </AuthLayout>
  );
}
