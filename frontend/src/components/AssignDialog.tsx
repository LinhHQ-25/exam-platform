import { useId, useState, type FormEvent } from "react";
import { Link } from "react-router-dom";

import { errorText } from "../api";
import { classesApi } from "../classes";
import {
  APPEAL_DAYS,
  assignmentsApi,
  fromLocalInput,
  SHOW_RESULT_LABEL,
  toLocalInput,
  type Assignment,
  type ShowResult,
} from "../lms";
import { useLoad } from "../useLoad";
import Button from "./Button";
import PageLoading from "./PageLoading";
import { InlineProblem } from "./PageProblem";

function nextQuarterHour(): Date {
  const date = new Date();
  date.setSeconds(0, 0);
  date.setMinutes(Math.ceil((date.getMinutes() + 1) / 15) * 15);
  return date;
}

// Giao một đề cho lớp học phần: chọn lớp, khung giờ, thời lượng và các tuỳ chọn khi thi.
export default function AssignDialog({
  exam,
  onDone,
  onCancel,
}: {
  exam: { id: number; title: string; course_id: number; essay_count: number };
  onDone: (assignment: Assignment) => void;
  onCancel: () => void;
}) {
  const id = useId();
  const { data: classes, error: classesError, loading, reload } = useLoad(() => classesApi.list());
  const start = nextQuarterHour();
  const [values, setValues] = useState({
    class_id: "",
    title: exam.title,
    opens_at: toLocalInput(start),
    closes_at: toLocalInput(new Date(start.getTime() + 2 * 3600 * 1000)),
    duration_minutes: "45",
    show_result: "after_close" as ShowResult,
    shuffle_questions: true,
    shuffle_choices: true,
    proctoring: false,
    open_book: false,
    allow_review: true,
    allow_photos: false,
    appeal_days: "7",
  });
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  if (loading && !classes) return <PageLoading inline />;
  if (classesError && !classes) return <InlineProblem error={classesError} onRetry={() => void reload()} />;
  const sorted = (classes ?? []).filter((item) => !item.archived).sort(
    (a, b) => Number(b.course_id === exam.course_id) - Number(a.course_id === exam.course_id),
  );
  if (sorted.length === 0) {
    return (
      <div className="ai-off">
        <p>Chưa có lớp học phần. Hãy tạo lớp và gửi mã cho sinh viên trước khi giao đề.</p>
        <div className="form-actions form-actions-end">
          <button type="button" className="btn btn-quiet" onClick={onCancel}>
            Đóng
          </button>
          <Link className="btn btn-primary" to="/lop-hoc?tao=1">
            Tạo lớp học phần
          </Link>
        </div>
      </div>
    );
  }

  async function submit(event: FormEvent) {
    event.preventDefault();
    const duration = Number(values.duration_minutes);
    if (!values.class_id) return setError("Chọn lớp cần giao.");
    if (!values.opens_at || !values.closes_at) return setError("Nhập đủ giờ mở và giờ đóng.");
    if (new Date(values.closes_at) <= new Date(values.opens_at)) return setError("Giờ đóng phải sau giờ mở.");
    if (!Number.isFinite(duration) || duration < 1 || duration > 600) return setError("Thời lượng từ 1 đến 600 phút.");
    setError("");
    setBusy(true);
    try {
      const created = await assignmentsApi.create({
        exam_id: exam.id,
        class_id: Number(values.class_id),
        title: values.title.trim() || exam.title,
        opens_at: fromLocalInput(values.opens_at),
        closes_at: fromLocalInput(values.closes_at),
        duration_minutes: duration,
        show_result: values.show_result,
        shuffle_questions: values.shuffle_questions,
        shuffle_choices: values.shuffle_choices,
        proctoring: values.proctoring,
        open_book: values.open_book,
        allow_review: values.allow_review,
        allow_photos: values.allow_photos,
        appeal_days: Number(values.appeal_days),
      });
      onDone(created);
    } catch (caught) {
      setError(errorText(caught, "Không giao được bài. Thử lại."));
    } finally {
      setBusy(false);
    }
  }

  const window_ = (new Date(values.closes_at).getTime() - new Date(values.opens_at).getTime()) / 60000;

  return (
    <form className="assign-form" onSubmit={submit} noValidate>
      {error && (
        <div className="alert alert-danger" role="alert">
          {error}
        </div>
      )}
      <label className="filter">
        <span>Lớp học phần</span>
        <select value={values.class_id} onChange={(event) => setValues({ ...values, class_id: event.target.value })}>
          <option value="">Chọn lớp</option>
          {sorted.map((item) => (
            <option key={item.id} value={item.id}>
              {item.name}
              {item.course_name ? `, ${item.course_name}` : ""} ({item.student_count} sinh viên)
            </option>
          ))}
        </select>
      </label>
      <label className="filter">
        <span>Tên bài hiển thị cho sinh viên</span>
        <input
          className="input"
          value={values.title}
          maxLength={200}
          onChange={(event) => setValues({ ...values, title: event.target.value })}
        />
      </label>
      <div className="form-row">
        <div className="filter">
          <span className="filter-head">
            <label htmlFor={`${id}-opens`}>Mở lúc</label>
            <button
              type="button"
              className="filter-action"
              onClick={() => setValues({ ...values, opens_at: toLocalInput(new Date()) })}
            >
              Mở ngay
            </button>
          </span>
          <input
            id={`${id}-opens`}
            type="datetime-local"
            className="input"
            value={values.opens_at}
            onChange={(event) => setValues({ ...values, opens_at: event.target.value })}
          />
        </div>
        <label className="filter">
          <span>Đóng lúc</span>
          <input
            type="datetime-local"
            className="input"
            value={values.closes_at}
            onChange={(event) => setValues({ ...values, closes_at: event.target.value })}
          />
        </label>
      </div>
      <div className="form-row">
        <label className="filter">
          <span>Thời gian làm bài (phút)</span>
          <input
            type="number"
            className="input"
            min={1}
            max={600}
            inputMode="numeric"
            value={values.duration_minutes}
            onChange={(event) => setValues({ ...values, duration_minutes: event.target.value })}
          />
        </label>
        <label className="filter">
          <span>Sinh viên xem điểm và đáp án</span>
          <select
            value={values.show_result}
            onChange={(event) => setValues({ ...values, show_result: event.target.value as ShowResult })}
          >
            {(Object.keys(SHOW_RESULT_LABEL) as ShowResult[]).map((key) => (
              <option key={key} value={key}>
                {SHOW_RESULT_LABEL[key]}
              </option>
            ))}
          </select>
        </label>
      </div>
      <label className="filter">
        <span>Nhận phúc khảo</span>
        <select value={values.appeal_days} onChange={(event) => setValues({ ...values, appeal_days: event.target.value })}>
          {APPEAL_DAYS.map((option) => (
            <option key={option.value} value={option.value}>
              {option.value ? `${option.label} sau khi có điểm` : option.label}
            </option>
          ))}
        </select>
      </label>
      {Number.isFinite(window_) && window_ > 0 && window_ < Number(values.duration_minutes) && (
        <p className="filter-hint">
          Khung giờ mở ngắn hơn thời lượng làm bài. Sinh viên bắt đầu muộn chỉ được làm đến giờ đóng.
        </p>
      )}
      <fieldset className="toggle-list">
        <legend className="field-label">Khi làm bài</legend>
        {(
          [
            ["shuffle_questions", "Xáo thứ tự câu hỏi cho mỗi sinh viên"],
            ["shuffle_choices", "Xáo thứ tự phương án (câu có “Cả A và B” hay “Tất cả đều đúng” giữ nguyên)"],
            ["proctoring", "Giám sát bằng camera và ghi lại khi rời trang"],
            ["open_book", "Cho phép dùng tài liệu giấy (không cảnh báo khi thấy sách vở)"],
            ["allow_photos", "Câu tự luận nộp được bằng ảnh chụp bài viết tay"],
            ["allow_review", "Cho sinh viên ôn lại đề sau khi bài đóng"],
          ] as const
        )
          .filter(([key]) => key !== "allow_photos" || exam.essay_count > 0)
          .map(([key, label]) => (
          <label key={key} className="toggle" htmlFor={`${id}-${key}`}>
            <input
              id={`${id}-${key}`}
              type="checkbox"
              role="switch"
              checked={values[key]}
              onChange={(event) => setValues({ ...values, [key]: event.target.checked })}
            />
            <span className="toggle-track" aria-hidden="true" />
            <span>{label}</span>
          </label>
        ))}
      </fieldset>
      {values.proctoring && (
        <p className="filter-hint">
          Muốn biết camera nhận ra được gì,{" "}
          <a href="/thu-giam-sat" target="_blank" rel="noreferrer">
            thử trên máy này
          </a>{" "}
          (mở ở thẻ mới).
        </p>
      )}
      <div className="form-actions form-actions-end">
        <button type="button" className="btn btn-quiet" onClick={onCancel}>
          Huỷ
        </button>
        <Button type="submit" loading={busy}>
          Giao bài
        </Button>
      </div>
    </form>
  );
}
