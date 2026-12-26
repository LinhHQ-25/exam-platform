import { useState, type FormEvent } from "react";
import { Link } from "react-router-dom";

import { api, ApiError, errorText } from "../api";
import { useAuth } from "../auth";
import { dateTime, relative } from "../lms";
import { requestsApi } from "../quick";
import { useLoad } from "../useLoad";
import Button from "./Button";
import { TextField } from "./Field";
import PageLoading from "./PageLoading";
import ProofPicker from "./ProofPicker";

/** Gia sư gửi minh chứng để được xác nhận là giảng viên, và xem kết quả duyệt. */
export default function TeacherRequestPanel() {
  const { refresh } = useAuth();
  const { data: request, setData, loading, error } = useLoad(() => requestsApi.mine());
  const [workplace, setWorkplace] = useState("");
  const [note, setNote] = useState("");
  const [files, setFiles] = useState<File[]>([]);
  const [errors, setErrors] = useState<{ workplace?: string; files?: string; form?: string }>({});
  const [busy, setBusy] = useState(false);
  const [code, setCode] = useState<string | null>(null);
  const [codeError, setCodeError] = useState("");

  async function useCode(event: FormEvent) {
    event.preventDefault();
    if (!code?.trim()) return setCodeError("Nhập mã khoa hoặc quản trị viên đưa cho bạn.");
    setBusy(true);
    setCodeError("");
    try {
      await api("/account/teacher-code", { json: { code: code.trim() } });
      await refresh();
    } catch (caught) {
      setCodeError(errorText(caught));
      setBusy(false);
    }
  }

  async function submit(event: FormEvent) {
    event.preventDefault();
    const next: typeof errors = {};
    if (workplace.trim().length < 3) next.workplace = "Nhập khoa và trường bạn đang dạy.";
    if (files.length === 0) next.files = "Đính kèm ít nhất một tệp.";
    setErrors(next);
    if (next.workplace || next.files) return;
    setBusy(true);
    try {
      setData(await requestsApi.send(workplace.trim(), note.trim(), files));
      setFiles([]);
    } catch (caught) {
      const fields = caught instanceof ApiError ? caught.fields : {};
      setErrors({ workplace: fields.workplace, files: fields.files, form: fields.workplace || fields.files ? undefined : errorText(caught, "Chưa gửi được. Thử lại.") });
    } finally {
      setBusy(false);
    }
  }

  return (
    <section className="panel account-request" aria-labelledby="xac-nhan-giang-vien">
      <h2 id="xac-nhan-giang-vien" className="panel-title">
        Xác nhận giảng viên
      </h2>
      {loading && !request ? (
        <PageLoading inline />
      ) : error ? (
        <div className="alert alert-danger" role="alert">
          {error.message}
        </div>
      ) : request?.status === "open" ? (
        <div className="request-wait">
          <p>
            <span className="status-pill status-info">Đang chờ duyệt</span>
          </p>
          <p>
            Bạn gửi {relative(request.created_at, "sau")}, nơi công tác: {request.workplace}. Quản trị viên sẽ xem {request.proofs.length} tệp minh chứng rồi trả lời
            ngay tại đây.
          </p>
          <p>
            Trong lúc chờ, bạn vẫn tổ chức được <Link to="/kiem-tra-nhanh">kiểm tra nhanh</Link>.
          </p>
        </div>
      ) : (
        <form className="form-narrow" onSubmit={submit} noValidate>
          {request?.status === "rejected" && (
            <div className="alert" role="status">
              Yêu cầu gửi {dateTime(request.created_at)} chưa được duyệt. Lý do: {request.reason}
            </div>
          )}
          {errors.form && (
            <div className="alert alert-danger" role="alert">
              {errors.form}
            </div>
          )}
          <p className="filter-hint">Giảng viên được xác nhận dùng thêm học phần, ngân hàng câu hỏi, lớp học phần, giao đề và giám sát.</p>
          <TextField
            label="Nơi công tác"
            placeholder="Khoa, trường"
            value={workplace}
            maxLength={200}
            onChange={(event) => setWorkplace(event.target.value)}
            error={errors.workplace}
          />
          <ProofPicker files={files} onChange={setFiles} error={errors.files} />
          <TextField label="Ghi chú (không bắt buộc)" value={note} maxLength={1000} onChange={(event) => setNote(event.target.value)} />
          <p className="filter-hint">Chỉ quản trị viên xem được tệp. Tệp tự xoá 30 ngày sau khi có kết quả.</p>
          <div className="form-actions">
            <Button type="submit" loading={busy}>
              {busy ? "Đang gửi" : "Gửi yêu cầu"}
            </Button>
          </div>
        </form>
      )}
      {code === null ? (
        <button type="button" className="text-button account-code" onClick={() => setCode("")}>
          Đã được cấp mã giảng viên? Nhập mã
        </button>
      ) : (
        <form className="form-narrow account-code" onSubmit={useCode} noValidate>
          <TextField label="Mã giảng viên" autoComplete="off" autoFocus value={code} onChange={(event) => setCode(event.target.value)} error={codeError} />
          <Button type="submit" variant="secondary" loading={busy}>
            Dùng mã này
          </Button>
        </form>
      )}
    </section>
  );
}
