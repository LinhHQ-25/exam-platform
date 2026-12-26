import { useState, type FormEvent } from "react";
import { Link } from "react-router-dom";

import { api, EMAIL_PATTERN, errorText } from "../api";
import AuthLayout from "../components/AuthLayout";
import Button from "../components/Button";
import { TextField } from "../components/Field";
import { siteApi } from "../lms";
import { useDocumentTitle } from "../useDocumentTitle";
import { useLoad } from "../useLoad";

export default function ForgotPasswordPage() {
  useDocumentTitle("Quên mật khẩu");
  const { data: site } = useLoad(() => siteApi.info());
  const [email, setEmail] = useState("");
  const [error, setError] = useState("");
  const [problem, setProblem] = useState("");
  const [busy, setBusy] = useState(false);
  const [sent, setSent] = useState(false);

  async function submit(event: FormEvent) {
    event.preventDefault();
    setProblem("");
    if (!EMAIL_PATTERN.test(email.trim())) return setError("Nhập email bạn đã đăng ký, ví dụ ten@truong.edu.vn.");
    setError("");
    setBusy(true);
    try {
      await api("/auth/forgot-password", { json: { email: email.trim() } });
      setSent(true);
    } catch (caught) {
      setProblem(errorText(caught, "Chưa gửi được yêu cầu. Thử lại."));
    } finally {
      setBusy(false);
    }
  }

  return (
    <AuthLayout>
      {sent ? (
        <div className="auth-form" role="status">
          <h1 className="page-title">Kiểm tra hộp thư</h1>
          <p className="page-intro">
            Nếu {email.trim()} đã có tài khoản, đường dẫn đặt lại mật khẩu đang được gửi tới. Đường dẫn dùng được một lần, trong 30 phút.
          </p>
          <p className="auth-switch">
            Không thấy thư? Xem mục thư rác hoặc{" "}
            <button type="button" className="text-button" onClick={() => setSent(false)}>
              gửi lại
            </button>
            .
          </p>
          <Link className="btn btn-secondary btn-block" to="/dang-nhap">
            Về trang đăng nhập
          </Link>
        </div>
      ) : (
        <form className="auth-form" onSubmit={submit} noValidate>
          <h1 className="page-title">Quên mật khẩu</h1>
          <p className="page-intro">Nhập email đã đăng ký để nhận đường dẫn đặt mật khẩu mới.</p>
          {problem && (
            <div className="alert alert-danger" role="alert">
              {problem}
            </div>
          )}
          {site && !site.mail && (
            <div className="alert" role="status">
              Máy chủ này chưa bật gửi thư. Hãy liên hệ người quản trị để được cấp đường dẫn đặt lại mật khẩu.
            </div>
          )}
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
          <Button type="submit" block loading={busy} disabled={site?.mail === false}>
            {busy ? "Đang gửi" : "Gửi đường dẫn"}
          </Button>
          <p className="auth-switch">
            Nhớ ra mật khẩu? <Link to="/dang-nhap">Đăng nhập</Link>
          </p>
        </form>
      )}
    </AuthLayout>
  );
}
