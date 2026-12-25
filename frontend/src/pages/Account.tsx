import { useRef, useState, type FormEvent } from "react";

import { api, ApiError, ROLE_LABEL } from "../api";
import { useAuth } from "../auth";
import Button from "../components/Button";
import { PasswordField } from "../components/Field";
import { useDocumentTitle } from "../useDocumentTitle";

type FieldName = "current" | "next" | "confirm";
type Errors = Partial<Record<FieldName, string>>;

export default function AccountPage() {
  useDocumentTitle("Tài khoản");
  const { user } = useAuth();
  const [values, setValues] = useState({ current: "", next: "", confirm: "" });
  const [errors, setErrors] = useState<Errors>({});
  const [formError, setFormError] = useState("");
  const [saved, setSaved] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const refs = {
    current: useRef<HTMLInputElement>(null),
    next: useRef<HTMLInputElement>(null),
    confirm: useRef<HTMLInputElement>(null),
  };
  if (!user) return null;

  function update(name: FieldName, value: string) {
    setValues((current) => ({ ...current, [name]: value }));
    setSaved(false);
  }

  function showErrors(next: Errors) {
    setErrors(next);
    const first = (["current", "next", "confirm"] as FieldName[]).find((name) => next[name]);
    if (first) refs[first].current?.focus();
    return Boolean(first);
  }

  async function handleSubmit(event: FormEvent) {
    event.preventDefault();
    setFormError("");
    setSaved(false);

    const next: Errors = {};
    if (!values.current) next.current = "Nhập mật khẩu hiện tại.";
    if (values.next.length < 8) next.next = "Mật khẩu mới cần ít nhất 8 ký tự.";
    else if (values.next === values.current) next.next = "Mật khẩu mới phải khác mật khẩu hiện tại.";
    if (values.confirm !== values.next) next.confirm = "Hai mật khẩu mới chưa khớp nhau.";
    if (showErrors(next)) return;

    setSubmitting(true);
    try {
      await api("/auth/change-password", {
        json: { current_password: values.current, new_password: values.next },
      });
      setValues({ current: "", next: "", confirm: "" });
      setSaved(true);
    } catch (error) {
      if (error instanceof ApiError && error.status === 400) showErrors({ current: error.message });
      else setFormError(error instanceof ApiError ? error.message : "Đổi mật khẩu không thành công. Thử lại.");
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div className="page">
      <header className="page-header">
        <h1 className="page-title">Tài khoản</h1>
      </header>

      <section className="section" aria-labelledby="thong-tin">
        <h2 id="thong-tin" className="section-title">
          Thông tin
        </h2>
        <dl className="details">
          <div>
            <dt>Họ và tên</dt>
            <dd>{user.full_name}</dd>
          </div>
          <div>
            <dt>Email</dt>
            <dd>{user.email}</dd>
          </div>
          <div>
            <dt>Vai trò</dt>
            <dd>{ROLE_LABEL[user.role]}</dd>
          </div>
        </dl>
      </section>

      <section className="section" aria-labelledby="doi-mat-khau">
        <h2 id="doi-mat-khau" className="section-title">
          Đổi mật khẩu
        </h2>
        <form className="form-narrow" onSubmit={handleSubmit} noValidate>
          {formError && (
            <div className="alert alert-danger" role="alert">
              {formError}
            </div>
          )}
          <PasswordField
            ref={refs.current}
            label="Mật khẩu hiện tại"
            autoComplete="current-password"
            value={values.current}
            onChange={(event) => update("current", event.target.value)}
            error={errors.current}
          />
          <PasswordField
            ref={refs.next}
            label="Mật khẩu mới"
            autoComplete="new-password"
            hint="Ít nhất 8 ký tự."
            value={values.next}
            onChange={(event) => update("next", event.target.value)}
            error={errors.next}
          />
          <PasswordField
            ref={refs.confirm}
            label="Nhập lại mật khẩu mới"
            autoComplete="new-password"
            value={values.confirm}
            onChange={(event) => update("confirm", event.target.value)}
            error={errors.confirm}
          />
          <div className="form-actions">
            <Button type="submit" loading={submitting}>
              {submitting ? "Đang đổi mật khẩu" : "Đổi mật khẩu"}
            </Button>
            <p className="form-status" role="status">
              {saved ? "Đã đổi mật khẩu." : ""}
            </p>
          </div>
        </form>
      </section>
    </div>
  );
}
