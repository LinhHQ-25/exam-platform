import { Download, FileText } from "lucide-react";
import { useEffect, useState } from "react";

import { download, errorText } from "../api";
import Avatar from "../components/Avatar";
import Button from "../components/Button";
import Confirm from "../components/Confirm";
import EmptyState from "../components/EmptyState";
import Modal from "../components/Modal";
import PageLoading from "../components/PageLoading";
import { dateTime, relative } from "../lms";
import { requestsApi, type TeacherRequestRow } from "../quick";
import { useDocumentTitle } from "../useDocumentTitle";
import { useLoad } from "../useLoad";

type Status = TeacherRequestRow["status"];
type Proof = TeacherRequestRow["proofs"][number];

const TABS: { id: Status; label: string; empty: string }[] = [
  { id: "open", label: "Đang chờ", empty: "Không còn yêu cầu nào đang chờ." },
  { id: "approved", label: "Đã duyệt", empty: "Chưa duyệt yêu cầu nào." },
  { id: "rejected", label: "Đã từ chối", empty: "Chưa từ chối yêu cầu nào." },
];

const REASONS = [
  "Ảnh mờ, không đọc được họ tên và đơn vị.",
  "Họ tên trên giấy tờ khác với tên tài khoản.",
  "Giấy tờ đã hết hạn.",
  "Tệp gửi lên không chứng minh bạn đang giảng dạy.",
];

const proofPath = (request: number, proof: number) => `/teacher-requests/${request}/proofs/${proof}`;

/** Ảnh minh chứng tải qua API rồi hiện từ bộ nhớ, không có địa chỉ nào mở trực tiếp được. */
function ProofImage({ request, proof, onOpen }: { request: number; proof: Proof; onOpen: (url: string) => void }) {
  const [url, setUrl] = useState("");
  const [failed, setFailed] = useState(false);
  useEffect(() => {
    let made = "";
    let active = true;
    fetch(`/api${proofPath(request, proof.id)}`)
      .then((response) => (response.ok ? response.blob() : Promise.reject(new Error())))
      .then((blob) => {
        made = URL.createObjectURL(blob);
        if (active) setUrl(made);
        else URL.revokeObjectURL(made);
      })
      .catch(() => active && setFailed(true));
    return () => {
      active = false;
      if (made) URL.revokeObjectURL(made);
    };
  }, [request, proof.id]);
  if (failed) return <span className="proof-thumb is-empty">Không tải được</span>;
  if (!url) return <span className="proof-thumb is-empty">Đang tải</span>;
  return (
    <button type="button" className="proof-thumb" onClick={() => onOpen(url)} aria-label={`Xem lớn ${proof.filename}`}>
      <img src={url} alt={`Minh chứng ${proof.filename}`} />
    </button>
  );
}

function RequestCard({ item, onDecided }: { item: TeacherRequestRow; onDecided: () => void }) {
  const [dialog, setDialog] = useState<"approve" | "reject" | null>(null);
  const [zoom, setZoom] = useState("");
  const [reason, setReason] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  async function reject() {
    if (reason.trim().length < 5) return setError("Ghi lý do để người gửi biết cần bổ sung gì.");
    setBusy(true);
    setError("");
    try {
      await requestsApi.reject(item.id, reason.trim());
      onDecided();
    } catch (caught) {
      setError(errorText(caught));
      setBusy(false);
    }
  }

  return (
    <li className="request-card">
      <div className="request-who">
        <Avatar name={item.full_name} />
        <div>
          <h2>{item.full_name}</h2>
          <p>{item.email}</p>
        </div>
        <time dateTime={item.created_at} title={dateTime(item.created_at)}>
          {relative(item.created_at, "sau")}
        </time>
      </div>
      <div className="request-proofs">
        {item.proofs.map((proof) =>
          proof.media_type === "application/pdf" ? (
            <button
              key={proof.id}
              type="button"
              className="proof-thumb is-file"
              onClick={() => void download(proofPath(item.id, proof.id), proof.filename).catch((caught) => setError(errorText(caught)))}
            >
              <FileText className="ic" aria-hidden="true" />
              <span>{proof.filename}</span>
              <small>
                <Download className="ic ic-small" aria-hidden="true" /> Tải PDF
              </small>
            </button>
          ) : (
            <ProofImage key={proof.id} request={item.id} proof={proof} onOpen={setZoom} />
          ),
        )}
        {item.proofs.length === 0 && <span className="proof-thumb is-empty">Tệp đã tự xoá sau 30 ngày</span>}
      </div>
      <dl className="request-facts">
        <div>
          <dt>Nơi công tác</dt>
          <dd>{item.workplace}</dd>
        </div>
        {item.note && (
          <div>
            <dt>Ghi chú</dt>
            <dd>{item.note}</dd>
          </div>
        )}
        <div>
          <dt>Tạo tài khoản</dt>
          <dd>
            {dateTime(item.registered_at)}
            {item.earlier > 0 && `, đã gửi ${item.earlier} lần trước đó`}
          </dd>
        </div>
        {item.decided_at && (
          <div>
            <dt>Kết quả</dt>
            <dd>
              {item.status === "approved" ? "Đã duyệt" : `Từ chối: ${item.reason}`}, {dateTime(item.decided_at)}
              {item.reviewer && `, bởi ${item.reviewer}`}
            </dd>
          </div>
        )}
      </dl>
      {error && !dialog && (
        <div className="alert alert-danger" role="alert">
          {error}
        </div>
      )}
      {item.status === "open" && (
        <div className="form-actions">
          <Button type="button" onClick={() => setDialog("approve")}>
            Duyệt
          </Button>
          <Button type="button" variant="secondary" onClick={() => setDialog("reject")}>
            Từ chối
          </Button>
        </div>
      )}

      <Confirm
        open={dialog === "approve"}
        title="Xác nhận là giảng viên?"
        action="Duyệt"
        busyLabel="Đang duyệt"
        onConfirm={async () => {
          await requestsApi.approve(item.id);
          onDecided();
        }}
        onClose={() => setDialog(null)}
      >
        <p>
          {item.full_name} sẽ tạo được học phần, lớp học phần và xem bài làm của sinh viên trong lớp mình phụ trách. Hãy chắc chắn tên trên giấy tờ khớp với tên tài
          khoản.
        </p>
      </Confirm>

      <Modal open={dialog === "reject"} title="Từ chối yêu cầu" sticky onClose={() => setDialog(null)}>
        <div className="confirm-body">
          <p>Người gửi đọc được lý do này và có thể gửi lại.</p>
          <div className="reason-list" role="group" aria-label="Lý do thường gặp">
            {REASONS.map((text) => (
              <button key={text} type="button" aria-pressed={reason === text} onClick={() => setReason(text)}>
                {text}
              </button>
            ))}
          </div>
          <label className="filter">
            <span>Lý do</span>
            <textarea className="input textarea" rows={3} maxLength={500} value={reason} onChange={(event) => setReason(event.target.value)} />
          </label>
          {error && <p className="field-error">{error}</p>}
        </div>
        <div className="form-actions form-actions-end">
          <button type="button" className="btn btn-quiet" onClick={() => setDialog(null)}>
            Huỷ
          </button>
          <Button type="button" className="btn-danger" loading={busy} onClick={() => void reject()}>
            Từ chối
          </Button>
        </div>
      </Modal>

      <Modal open={Boolean(zoom)} title={item.full_name} wide onClose={() => setZoom("")}>
        <img className="proof-large" src={zoom || undefined} alt={`Minh chứng của ${item.full_name}`} />
      </Modal>
    </li>
  );
}

export default function TeacherRequestsPage() {
  useDocumentTitle("Duyệt giảng viên");
  const [status, setStatus] = useState<Status>("open");
  const { data, error, loading, reload } = useLoad(() => requestsApi.list(status), [status]);
  const tab = TABS.find((item) => item.id === status)!;

  return (
    <div className="page page-wide">
      <header className="page-header">
        <h1 className="page-title">Duyệt giảng viên</h1>
        <p className="page-intro">Người chưa có mã giảng viên gửi minh chứng để được cấp quyền. Mỗi lần mở tệp đều được ghi vào nhật ký.</p>
      </header>
      <div className="chip-row" role="group" aria-label="Lọc yêu cầu">
        {TABS.map((item) => (
          <button key={item.id} type="button" className="chip" aria-pressed={status === item.id} onClick={() => setStatus(item.id)}>
            {item.label}
            {status === item.id && data && <span className="chip-count">{data.length}</span>}
          </button>
        ))}
      </div>
      {loading ? (
        <PageLoading inline />
      ) : error ? (
        <div className="alert alert-danger" role="alert">
          {error.message}{" "}
          <button type="button" className="text-button" onClick={() => void reload()}>
            Thử lại
          </button>
        </div>
      ) : data?.length ? (
        <ul className="request-list">
          {data.map((item) => (
            <RequestCard key={item.id} item={item} onDecided={() => void reload()} />
          ))}
        </ul>
      ) : (
        <EmptyState title={tab.empty}>{status === "open" ? "Yêu cầu mới sẽ hiện ở đây và trên chuông thông báo." : "Chọn mục khác ở trên để xem."}</EmptyState>
      )}
    </div>
  );
}
