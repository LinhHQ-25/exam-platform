import { useEffect, useState, type FormEvent } from "react";
import { Link } from "react-router-dom";

import { api, ApiError, errorText } from "../api";
import AuthLayout from "../components/AuthLayout";
import Button from "../components/Button";
import { PasswordField } from "../components/Field";
import { useDocumentTitle } from "../useDocumentTitle";

export default function ResetPasswordPage() {
  useDocumentTitle("Đặt mật khẩu mới");
  // Mã nằm sau dấu # nên không bị gửi lên máy chủ; đọc xong thì xoá khỏi thanh địa chỉ và lịch sử duyệt web.
  const [token] = useState(() => window.location.hash.slice(1));
  const [password, setPassword] = useState("");
  const [again, setAgain] = useState("");
  const [errors, setErrors] = useState<{ password?: string; again?: string }>({});
  const [problem, setProblem] = useState("");
  const [busy, setBusy] = useState(false);
  const [done, setDone] = useState(false);

  useEffect(() => {
    if (window.location.hash) window.history.replaceState(null, "", window.location.pathname);
  }, []);

  async function submit(event: FormEvent) {
    event.preventDefault();
    setProblem("");
    const next = {
      password: password.length < 8 ? "Mật khẩu cần ít nhất 8 ký tự." : undefined,
      again: password !== again ? "Hai lần nhập chưa giống nhau." : undefined,
    };
    setErrors(next);
    if (next.password || next.again) return;
    setBusy(true);
    try {
      await api("/auth/reset-password", { json: { token, new_password: password } });
      setDone(true);
    } catch (caught) {
      const field = caught instanceof ApiError ? caught.fields.new_password : undefined;
      if (field) setErrors({ password: field });
      else setProblem(errorText(caught, "Chưa đổi được mật khẩu. Thử lại."));
    } finally {
      setBusy(false);
    }
  }

  return (
    <AuthLayout>
      {done || !token ? (
        <div className="auth-form">
          <h1 className="page-title">{done ? "Đã đổi mật khẩu" : "Đường dẫn không đầy đủ"}</h1>
          <p className="page-intro">
            {done
              ? "Mọi thiết bị đang đăng nhập đã được đăng xuất. Hãy đăng nhập lại bằng mật khẩu mới."
              : "Hãy mở lại đường dẫn trong thư, hoặc yêu cầu gửi thư mới."}
          </p>
          <Link className="btn btn-primary btn-block" to={done ? "/dang-nhap" : "/quen-mat-khau"}>
            {done ? "Đăng nhập" : "Yêu cầu đường dẫn mới"}
          </Link>
        </div>
      ) : (
        <form className="auth-form" onSubmit={submit} noValidate>
          <h1 className="page-title">Đặt mật khẩu mới</h1>
          <p className="page-intro">Sau khi đổi, các thiết bị khác đang đăng nhập sẽ bị đăng xuất.</p>
          {problem && (
            <div className="alert alert-danger" role="alert">
              {problem} <Link to="/quen-mat-khau">Yêu cầu đường dẫn mới</Link>
            </div>
          )}
          <PasswordField
            label="Mật khẩu mới"
            name="new-password"
            autoComplete="new-password"
            hint="Ít nhất 8 ký tự. Một cụm vài từ dễ nhớ an toàn hơn một từ ngắn có ký tự lạ."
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
        </form>
      )}
    </AuthLayout>
  );
}
