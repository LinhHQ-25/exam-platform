import { Plus } from "lucide-react";
import { useState } from "react";
import { Link, useNavigate } from "react-router-dom";

import { errorText } from "../api";
import { useAuth } from "../auth";
import Button from "../components/Button";
import Modal from "../components/Modal";
import PageLoading from "../components/PageLoading";
import { examsApi, points, relative } from "../lms";
import { QUICK_STATE, quickApi, requestsApi, type QuickSummary } from "../quick";
import { useDocumentTitle } from "../useDocumentTitle";
import { useLoad } from "../useLoad";

function FromExam({ onClose }: { onClose: () => void }) {
  const navigate = useNavigate();
  const { data, error, loading } = useLoad(() => examsApi.list());
  const [busy, setBusy] = useState(0);
  const [problem, setProblem] = useState("");
  const usable = (data ?? []).filter((exam) => exam.question_count > exam.essay_count);

  async function use(id: number) {
    setBusy(id);
    setProblem("");
    try {
      const test = await quickApi.fromExam(id);
      navigate(`/kiem-tra-nhanh/${test.id}`);
    } catch (caught) {
      setProblem(errorText(caught));
      setBusy(0);
    }
  }

  return (
    <>
      <div className="confirm-body">
        <p>Các câu trắc nghiệm được chép sang bài mới. Câu tự luận bị bỏ qua vì kiểm tra nhanh chấm hoàn toàn tự động.</p>
        {(problem || error) && <p className="field-error">{problem || error?.message}</p>}
        {loading ? (
          <PageLoading inline />
        ) : usable.length === 0 ? (
          <p>Bạn chưa có đề nào có câu trắc nghiệm.</p>
        ) : (
          <ul className="pick-exams">
            {usable.map((exam) => (
              <li key={exam.id}>
                <span>
                  <b>{exam.title}</b>
                  <small>
                    {exam.course_name}, {exam.question_count - exam.essay_count} câu trắc nghiệm
                  </small>
                </span>
                <Button type="button" variant="secondary" className="btn-small" loading={busy === exam.id} disabled={busy !== 0} onClick={() => void use(exam.id)}>
                  Dùng đề này
                </Button>
              </li>
            ))}
          </ul>
        )}
      </div>
      <div className="form-actions form-actions-end">
        <button type="button" className="btn btn-quiet" onClick={onClose}>
          Đóng
        </button>
      </div>
    </>
  );
}

function Row({ item }: { item: QuickSummary }) {
  const state = QUICK_STATE[item.state];
  return (
    <li className={`quick-row is-${item.state}`}>
      <Link to={`/kiem-tra-nhanh/${item.id}`}>
        <span className="quick-row-title">{item.title}</span>
        <span className="quick-row-meta">
          <span className={`status-pill status-${state.tone}`}>{state.label}</span>
          {item.question_count} câu, {item.duration_minutes} phút
        </span>
        <span className="quick-row-people">
          {item.state === "draft" ? (
            <span className="muted">Chưa mở phòng</span>
          ) : (
            <>
              <b>{item.submitted}</b>/{item.joined} đã nộp
            </>
          )}
        </span>
        <span className="quick-row-score">{item.average !== null ? <b className="score">{points(item.average)}</b> : null}</span>
        <time dateTime={item.started_at ?? item.created_at}>{relative(item.started_at ?? item.created_at, "sau")}</time>
      </Link>
    </li>
  );
}

const STEPS = [
  { title: "Dán đề", text: "Chép cả đề từ Word, đáp án đánh dấu * hoặc để bảng đáp án ở cuối." },
  { title: "Gửi mã", text: "Học sinh quét QR hoặc gõ mã sáu ký tự rồi nhập tên. Không cần tài khoản." },
  { title: "Xem điểm", text: "Máy chấm ngay khi nộp. Có bảng điểm, câu nào cả lớp hay sai, và tệp Excel." },
];

export default function QuickTestsPage() {
  useDocumentTitle("Kiểm tra nhanh");
  const { user } = useAuth();
  const { data, error, loading, reload } = useLoad(() => quickApi.list());
  const request = useLoad(() => (user?.role === "tutor" ? requestsApi.mine() : Promise.resolve(null)), [user?.role]);
  const [choosing, setChoosing] = useState(false);

  return (
    <div className="page page-wide">
      <header className="page-header page-header-row">
        <div>
          <h1 className="page-title">Kiểm tra nhanh</h1>
          <p className="page-intro">Cho lớp học thêm, buổi ôn tập hay vài câu hỏi giữa giờ. Không cần tạo học phần hay lớp.</p>
        </div>
        <div className="page-header-actions">
          {user?.role === "teacher" && (
            <button type="button" className="btn btn-secondary" onClick={() => setChoosing(true)}>
              Lấy từ đề thi
            </button>
          )}
          <Link className="btn btn-primary" to="/kiem-tra-nhanh/moi">
            <Plus className="ic" aria-hidden="true" /> Tạo bài kiểm tra
          </Link>
        </div>
      </header>

      {request.data?.status === "open" && (
        <div className="alert" role="status">
          Yêu cầu xác nhận giảng viên của bạn đang chờ duyệt. <Link to="/tai-khoan">Xem chi tiết</Link>
        </div>
      )}
      {request.data?.status === "rejected" && (
        <div className="alert" role="status">
          Yêu cầu xác nhận giảng viên chưa được duyệt: {request.data.reason} <Link to="/tai-khoan">Gửi lại</Link>
        </div>
      )}

      {loading && !data ? (
        <PageLoading inline />
      ) : error ? (
        <div className="alert alert-danger" role="alert">
          {error.message}{" "}
          <button type="button" className="text-button" onClick={() => void reload()}>
            Thử lại
          </button>
        </div>
      ) : data && data.length > 0 ? (
        <ul className="quick-rows">
          {data.map((item) => (
            <Row key={item.id} item={item} />
          ))}
        </ul>
      ) : (
        <section className="quick-start" aria-label="Cách dùng">
          <ol>
            {STEPS.map((step) => (
              <li key={step.title}>
                <h2>{step.title}</h2>
                <p>{step.text}</p>
              </li>
            ))}
          </ol>
          <Link className="btn btn-primary btn-large" to="/kiem-tra-nhanh/moi">
            Tạo bài đầu tiên
          </Link>
        </section>
      )}

      <Modal open={choosing} title="Lấy từ đề thi có sẵn" onClose={() => setChoosing(false)}>
        <FromExam onClose={() => setChoosing(false)} />
      </Modal>
    </div>
  );
}
