import { Download } from "lucide-react";
import { useState, type FormEvent } from "react";
import { Link, useNavigate } from "react-router-dom";

import { api, ApiError, download, errorText, type Role } from "../api";
import { useAuth } from "../auth";
import Button from "./Button";
import { PasswordField, TextField } from "./Field";
import Modal from "./Modal";

const KEPT: Record<Exclude<Role, "admin">, string> = {
  student: "Nếu bạn đã nộp bài, họ tên, mã số và điểm vẫn nằm trong sổ điểm của lớp. Email, mật khẩu và các thiết bị đăng nhập bị xoá.",
  teacher: "Học phần, ngân hàng câu hỏi, đề và bài kiểm tra nhanh của bạn bị xoá hẳn. Nếu còn phụ trách lớp nào, bạn phải xoá lớp đó trước.",
  tutor: "Mọi bài kiểm tra nhanh cùng tên và bài làm của học sinh bị xoá hẳn.",
};

/** Tải bản sao dữ liệu cá nhân và đóng tài khoản. */
export default function PersonalDataPanel({ role }: { role: Role }) {
  const { logout } = useAuth();
  const navigate = useNavigate();
  const [closing, setClosing] = useState(false);
  const [password, setPassword] = useState("");
  const [code, setCode] = useState("");
  const [needsCode, setNeedsCode] = useState(false);
  const [error, setError] = useState("");
  const [problem, setProblem] = useState("");
  const [busy, setBusy] = useState(false);

  async function submit(event: FormEvent) {
    event.preventDefault();
    if (!password) return setError("Nhập mật khẩu.");
    setBusy(true);
    setError("");
    try {
      await api("/account/close", { json: { password, code } });
      navigate("/", { replace: true });
      await logout();
    } catch (caught) {
      if (caught instanceof ApiError && caught.code === "second_factor_required") setNeedsCode(true);
      setError(errorText(caught, "Chưa đóng được tài khoản. Thử lại."));
      setBusy(false);
    }
  }

  function close() {
    setClosing(false);
    setPassword("");
    setCode("");
    setError("");
    setNeedsCode(false);
  }

  return (
    <section className="panel" aria-labelledby="du-lieu-ca-nhan">
      <h2 id="du-lieu-ca-nhan" className="panel-title">
        Dữ liệu của bạn
      </h2>
      <p className="filter-hint">
        Xem hệ thống giữ những gì ở trang <Link to="/quyen-rieng-tu">Quyền riêng tư</Link>.
      </p>
      {problem && <p className="field-error">{problem}</p>}
      <div className="form-actions">
        <button
          type="button"
          className="btn btn-secondary btn-small"
          onClick={() => {
            setProblem("");
            void download("/account/data", "du-lieu-cua-toi.json").catch((caught) => setProblem(errorText(caught)));
          }}
        >
          <Download className="ic" aria-hidden="true" /> Tải dữ liệu của tôi
        </button>
        {role !== "admin" && (
          <button type="button" className="btn btn-quiet btn-small btn-quiet-danger" onClick={() => setClosing(true)}>
            Đóng tài khoản
          </button>
        )}
      </div>
      {role !== "admin" && (
        <Modal open={closing} title="Đóng tài khoản?" sticky onClose={close}>
          <form className="assign-form" onSubmit={submit} noValidate>
            <p>{KEPT[role]} Không thể hoàn tác.</p>
            <PasswordField
              label="Mật khẩu hiện tại"
              autoComplete="current-password"
              value={password}
              onChange={(event) => setPassword(event.target.value)}
              error={needsCode ? undefined : error}
            />
            {needsCode && (
              <TextField label="Mã xác thực hai lớp" autoComplete="one-time-code" autoFocus maxLength={20} value={code} onChange={(event) => setCode(event.target.value)} error={error} />
            )}
            <div className="form-actions form-actions-end">
              <button type="button" className="btn btn-quiet" onClick={close}>
                Huỷ
              </button>
              <Button type="submit" className="btn-danger" loading={busy}>
                Đóng tài khoản
              </Button>
            </div>
          </form>
        </Modal>
      )}
    </section>
  );
}
