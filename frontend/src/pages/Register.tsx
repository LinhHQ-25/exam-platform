import { useRef, useState, type FormEvent } from "react";
import { Link, useLocation, useNavigate, useSearchParams } from "react-router-dom";

import { api, ApiError, EMAIL_PATTERN, STUDENT_CODE_PATTERN, type Role } from "../api";
import type { RegisterOut } from "../api-types";
import { useAuth } from "../auth";
import AuthLayout from "../components/AuthLayout";
import Button from "../components/Button";
import { PasswordField, TextField } from "../components/Field";
import ProofPicker from "../components/ProofPicker";
import { requestsApi } from "../quick";
import { useDocumentTitle } from "../useDocumentTitle";
import EmailCodeStep from "../components/EmailCodeStep";

type FieldName = "full_name" | "student_code" | "email" | "password" | "teacher_code" | "workplace";
type Joining = Exclude<Role, "admin">;
type Errors = Partial<Record<FieldName, string>>;

const ROLES: { value: Joining; label: string }[] = [
  { value: "student", label: "Sinh viên" },
  { value: "teacher", label: "Giảng viên" },
  { value: "tutor", label: "Gia sư" },
];
const FROM_LINK: Record<string, Joining> = { "giang-vien": "teacher", "giao-vien": "teacher", "gia-su": "tutor" };

const FIELD_ORDER: FieldName[] = ["full_name", "student_code", "email", "password", "teacher_code", "workplace"];

export default function RegisterPage() {
  useDocumentTitle("Đăng ký");
  const { refresh } = useAuth();
  const [waiting, setWaiting] = useState(false);
  const navigate = useNavigate();
  const location = useLocation();
  const [searchParams] = useSearchParams();

  const [values, setValues] = useState({ full_name: "", student_code: "", email: "", password: "", teacher_code: "", workplace: "" });
  const [files, setFiles] = useState<File[]>([]);
  const [filesError, setFilesError] = useState("");
  const [hasCode, setHasCode] = useState(true);
  const [role, setRole] = useState<Joining>(FROM_LINK[searchParams.get("vai-tro") ?? ""] ?? "student");
  const [errors, setErrors] = useState<Errors>({});
  const [formError, setFormError] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const refs = {
    full_name: useRef<HTMLInputElement>(null),
    student_code: useRef<HTMLInputElement>(null),
    email: useRef<HTMLInputElement>(null),
    password: useRef<HTMLInputElement>(null),
    teacher_code: useRef<HTMLInputElement>(null),
    workplace: useRef<HTMLInputElement>(null),
  };

  function update(name: FieldName, value: string) {
    setValues((current) => ({ ...current, [name]: value }));
    setErrors((current) => ({ ...current, [name]: undefined }));
  }

  function showErrors(next: Errors) {
    setErrors(next);
    const first = FIELD_ORDER.find((name) => next[name]);
    if (first) refs[first].current?.focus();
    return Boolean(first);
  }

  // Chưa có mã thì tạo tài khoản gia sư trước, kèm yêu cầu xác nhận; được duyệt sẽ thành giảng viên.
  const applying = role === "teacher" && !hasCode;

  /** Đăng nhập lần đầu ngay sau khi có tài khoản. */
  async function enter() {
    await api("/auth/login", { form: { username: values.email.trim(), password: values.password } });
    if (applying) {
      // Tài khoản đã có rồi, nên gửi minh chứng trục trặc thì gửi lại được ở trang Tài khoản.
      await requestsApi.send(values.workplace.trim(), "", files).catch(() => undefined);
      navigate("/dang-ky", { replace: true, state: { from: "/tai-khoan" } });
    }
    await refresh();
  }

  async function handleSubmit(event: FormEvent) {
    event.preventDefault();
    setFormError("");

    const next: Errors = {};
    if (values.full_name.trim().length < 2) next.full_name = "Nhập họ và tên.";
    if (role === "student" && !STUDENT_CODE_PATTERN.test(values.student_code.trim()))
      next.student_code = "Nhập mã số trên thẻ sinh viên, từ 4 đến 20 chữ và số.";
    if (!values.email.trim()) next.email = "Nhập email.";
    else if (!EMAIL_PATTERN.test(values.email.trim())) next.email = "Email chưa đúng định dạng, ví dụ ten@truong.edu.vn.";
    if (values.password.length < 8) next.password = "Mật khẩu cần ít nhất 8 ký tự.";
    if (role === "teacher" && hasCode && !values.teacher_code.trim()) next.teacher_code = "Nhập mã giảng viên, hoặc gửi minh chứng nếu chưa có mã.";
    if (applying && values.workplace.trim().length < 3) next.workplace = "Nhập khoa và trường bạn đang dạy.";
    setFilesError(applying && files.length === 0 ? "Đính kèm ít nhất một tệp." : "");
    if (showErrors(next) || (applying && files.length === 0)) return;

    setSubmitting(true);
    try {
      const made = await api<RegisterOut>("/auth/register", {
        json: {
          full_name: values.full_name.trim(),
          email: values.email.trim(),
          password: values.password,
          role: applying ? "tutor" : role,
          student_code: role === "student" ? values.student_code.trim() : null,
          teacher_code: role === "teacher" && hasCode ? values.teacher_code.trim() : null,
        },
      });
      if (made.needs_code) {
        setSubmitting(false);
        return setWaiting(true);
      }
      await enter();
    } catch (error) {
      setSubmitting(false);
      if (!(error instanceof ApiError)) return setFormError("Tạo tài khoản không thành công. Thử lại.");
      if (error.status === 409) return showErrors({ email: "Email này đã được đăng ký. Đăng nhập hoặc dùng email khác." });
      if (error.status === 403) return showErrors({ teacher_code: error.message });
      if (error.status === 422) showErrors(error.fields as Errors);
      setFormError(error.message);
    }
  }

  if (waiting)
    return (
      <AuthLayout>
        <EmailCodeStep email={values.email.trim()} password={values.password} onVerified={enter} onBack={() => setWaiting(false)} />
      </AuthLayout>
    );

  return (
    <AuthLayout>
      <form className="auth-form" onSubmit={handleSubmit} noValidate>
        <h1 className="page-title">Tạo tài khoản</h1>
        <p className="page-intro">
          Đã có tài khoản?{" "}
          <Link to="/dang-nhap" state={location.state}>
            Đăng nhập
          </Link>
        </p>

        {formError && (
          <div className="alert alert-danger" role="alert">
            {formError}
          </div>
        )}

        <fieldset className="segmented segmented-3">
          <legend className="field-label">Vai trò</legend>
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
        {role === "student" && (
          <TextField
            ref={refs.student_code}
            label="Mã số sinh viên"
            name="student_code"
            autoComplete="off"
            hint="Dùng để đối chiếu danh sách lớp và bảng điểm."
            value={values.student_code}
            onChange={(event) => update("student_code", event.target.value)}
            error={errors.student_code}
          />
        )}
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
        {role === "teacher" && hasCode && (
          <TextField
            ref={refs.teacher_code}
            label="Mã giảng viên"
            name="teacher_code"
            autoComplete="off"
            hint="Khoa hoặc quản trị viên cấp mã này."
            value={values.teacher_code}
            onChange={(event) => update("teacher_code", event.target.value)}
            error={errors.teacher_code}
          />
        )}

        {role === "teacher" && hasCode && (
          <button type="button" className="text-button auth-swap" onClick={() => setHasCode(false)}>
            Chưa có mã? Gửi minh chứng để quản trị viên duyệt
          </button>
        )}
        {applying && (
          <>
            <TextField
              ref={refs.workplace}
              label="Nơi công tác"
              name="workplace"
              autoComplete="organization"
              placeholder="Khoa, trường"
              value={values.workplace}
              onChange={(event) => update("workplace", event.target.value)}
              error={errors.workplace}
            />
            <ProofPicker
              files={files}
              onChange={(next) => {
                setFiles(next);
                setFilesError("");
              }}
              error={filesError}
            />
            <p className="field-hint">Trong lúc chờ duyệt, bạn dùng được phần Kiểm tra nhanh.</p>
            <button type="button" className="text-button auth-swap" onClick={() => setHasCode(true)}>
              Tôi có mã giảng viên
            </button>
          </>
        )}
        {role === "tutor" && (
          <p className="field-hint">Dành cho lớp học thêm, lớp ngoài trường: dán đề, gửi mã cho học sinh, có điểm ngay. Học sinh không cần tài khoản.</p>
        )}

        <Button type="submit" block loading={submitting}>
          {submitting ? "Đang tạo tài khoản" : "Tạo tài khoản"}
        </Button>
        <p className="auth-terms">
          Tạo tài khoản nghĩa là bạn đồng ý với <Link to="/dieu-khoan">Điều khoản sử dụng</Link> và đã đọc <Link to="/quyen-rieng-tu">Quyền riêng tư</Link>.
        </p>
      </form>
    </AuthLayout>
  );
}
