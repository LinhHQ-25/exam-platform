import { useRef, useState, type FormEvent } from "react";
import { Link, useNavigate, useSearchParams } from "react-router-dom";

import { api, ApiError, EMAIL_PATTERN, type Role } from "../api";
import { useAuth } from "../auth";
import AuthLayout from "../components/AuthLayout";
import Button from "../components/Button";
import { PasswordField, TextField } from "../components/Field";
import { useDocumentTitle } from "../useDocumentTitle";

type FieldName = "full_name" | "email" | "password" | "teacher_code";
type Errors = Partial<Record<FieldName, string>>;

const ROLES: { value: Role; label: string }[] = [
  { value: "student", label: "Học sinh" },
  { value: "teacher", label: "Giáo viên" },
];

const FIELD_ORDER: FieldName[] = ["full_name", "email", "password", "teacher_code"];

export default function RegisterPage() {
  useDocumentTitle("Đăng ký");
  const { login } = useAuth();
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();

  const [values, setValues] = useState({ full_name: "", email: "", password: "", teacher_code: "" });
  const [role, setRole] = useState<Role>(searchParams.get("vai-tro") === "giao-vien" ? "teacher" : "student");
  const [errors, setErrors] = useState<Errors>({});
  const [formError, setFormError] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const refs = {
    full_name: useRef<HTMLInputElement>(null),
    email: useRef<HTMLInputElement>(null),
    password: useRef<HTMLInputElement>(null),
    teacher_code: useRef<HTMLInputElement>(null),
  };

  function update(name: FieldName, value: string) {
    setValues((current) => ({ ...current, [name]: value }));
  }

  function showErrors(next: Errors) {
    setErrors(next);
    const first = FIELD_ORDER.find((name) => next[name]);
    if (first) refs[first].current?.focus();
    return Boolean(first);
  }

  async function handleSubmit(event: FormEvent) {
    event.preventDefault();
    setFormError("");

    const next: Errors = {};
    if (values.full_name.trim().length < 2) next.full_name = "Nhập họ và tên.";
    if (!values.email.trim()) next.email = "Nhập email.";
    else if (!EMAIL_PATTERN.test(values.email.trim())) next.email = "Email chưa đúng định dạng, ví dụ ten@truong.edu.vn.";
    if (values.password.length < 8) next.password = "Mật khẩu cần ít nhất 8 ký tự.";
    if (role === "teacher" && !values.teacher_code.trim()) next.teacher_code = "Nhập mã giáo viên.";
    if (showErrors(next)) return;

    setSubmitting(true);
    try {
      await api("/auth/register", {
        json: {
          full_name: values.full_name.trim(),
          email: values.email.trim(),
          password: values.password,
          role,
          teacher_code: role === "teacher" ? values.teacher_code.trim() : null,
        },
      });
      await login(values.email.trim(), values.password);
      navigate("/tong-quan", { replace: true });
    } catch (error) {
      setSubmitting(false);
      if (!(error instanceof ApiError)) return setFormError("Tạo tài khoản không thành công. Thử lại.");
      if (error.status === 409) return showErrors({ email: "Email này đã được đăng ký. Đăng nhập hoặc dùng email khác." });
      if (error.status === 403) return showErrors({ teacher_code: error.message });
      if (error.status === 422) showErrors(error.fields as Errors);
      setFormError(error.message);
    }
  }

  return (
    <AuthLayout>
      <form className="auth-form" onSubmit={handleSubmit} noValidate>
        <h1 className="page-title">Tạo tài khoản</h1>
        <p className="page-intro">
          Đã có tài khoản? <Link to="/dang-nhap">Đăng nhập</Link>
        </p>

        {formError && (
          <div className="alert alert-danger" role="alert">
            {formError}
          </div>
        )}

        <fieldset className="segmented">
          <legend className="field-label">Bạn là</legend>
          <div className="segmented-options">
            {ROLES.map((option) => (
              <label key={option.value} className="segmented-option">
                <input
                  type="radio"
                  name="role"
                  value={option.value}
                  checked={role === option.value}
                  onChange={() => setRole(option.value)}
                />
                <span>{option.label}</span>
              </label>
            ))}
          </div>
        </fieldset>

        <TextField
          ref={refs.full_name}
          label="Họ và tên"
          name="full_name"
          autoComplete="name"
          value={values.full_name}
          onChange={(event) => update("full_name", event.target.value)}
          error={errors.full_name}
        />
        <TextField
          ref={refs.email}
          label="Email"
          type="email"
          name="email"
          autoComplete="email"
          inputMode="email"
          value={values.email}
          onChange={(event) => update("email", event.target.value)}
          error={errors.email}
        />
        <PasswordField
          ref={refs.password}
          label="Mật khẩu"
          name="password"
          autoComplete="new-password"
          hint="Ít nhất 8 ký tự."
          value={values.password}
          onChange={(event) => update("password", event.target.value)}
          error={errors.password}
        />
        {role === "teacher" && (
          <TextField
            ref={refs.teacher_code}
            label="Mã giáo viên"
            name="teacher_code"
            autoComplete="off"
            hint="Nhà trường hoặc quản trị viên cấp mã này cho giáo viên."
            value={values.teacher_code}
            onChange={(event) => update("teacher_code", event.target.value)}
            error={errors.teacher_code}
          />
        )}

        <Button type="submit" block loading={submitting}>
          {submitting ? "Đang tạo tài khoản" : "Tạo tài khoản"}
        </Button>
      </form>
    </AuthLayout>
  );
}
