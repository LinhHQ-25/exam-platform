import { useRef, useState, type FormEvent } from "react";
import { Link, useNavigate, useSearchParams } from "react-router-dom";

import { errorText } from "../api";
import Button from "../components/Button";
import ElementTile from "../components/ElementTile";
import EmptyState from "../components/EmptyState";
import { TextField } from "../components/Field";
import Modal from "../components/Modal";
import PageLoading from "../components/PageLoading";
import { SideSummary, StepList } from "../components/SideSummary";
import { coursesApi, type Course } from "../lms";
import { useDocumentTitle } from "../useDocumentTitle";
import { useLoad } from "../useLoad";

export function CourseForm({
  initial,
  submitLabel,
  onSubmit,
  onCancel,
}: {
  initial: { name: string; code: string };
  submitLabel: string;
  onSubmit: (values: { name: string; code: string }) => Promise<void>;
  onCancel?: () => void;
}) {
  const [values, setValues] = useState(initial);
  const [nameError, setNameError] = useState("");
  const [formError, setFormError] = useState("");
  const [busy, setBusy] = useState(false);
  const nameRef = useRef<HTMLInputElement>(null);

  async function handleSubmit(event: FormEvent) {
    event.preventDefault();
    if (values.name.trim().length < 2) {
      setNameError("Nhập tên học phần.");
      nameRef.current?.focus();
      return;
    }
    setNameError("");
    setFormError("");
    setBusy(true);
    try {
      await onSubmit({ name: values.name.trim(), code: values.code.trim() });
    } catch (caught) {
      setFormError(errorText(caught, "Không lưu được học phần. Thử lại."));
    } finally {
      setBusy(false);
    }
  }

  return (
    <form className="class-form" onSubmit={handleSubmit} noValidate>
      {formError && (
        <div className="alert alert-danger" role="alert">
          {formError}
        </div>
      )}
      <TextField
        ref={nameRef}
        label="Tên học phần"
        hint="Ví dụ: Cơ sở dữ liệu, Kinh tế chính trị Mác - Lênin."
        value={values.name}
        maxLength={150}
        onChange={(event) => setValues({ ...values, name: event.target.value })}
        error={nameError}
      />
      <TextField
        label="Mã học phần (không bắt buộc)"
        hint="Mã trong chương trình đào tạo của trường, ví dụ 4203003195."
        value={values.code}
        maxLength={20}
        onChange={(event) => setValues({ ...values, code: event.target.value })}
      />
      <div className="form-actions form-actions-end">
        {onCancel && (
          <button type="button" className="btn btn-quiet" onClick={onCancel}>
            Huỷ
          </button>
        )}
        <Button type="submit" loading={busy}>
          {submitLabel}
        </Button>
      </div>
    </form>
  );
}

function CourseCard({ course }: { course: Course }) {
  return (
    <Link to={`/hoc-phan/${course.id}`} className="course-card">
      <ElementTile subject={{ name: course.name }} size="md" />
      <span className="course-card-text">
        <b>{course.name}</b>
        {course.code && <span className="course-code">{course.code}</span>}
      </span>
      <span className="course-card-stats">
        <span>
          <b>{course.question_count}</b> câu hỏi
        </span>
        <span>
          <b>{course.exam_count}</b> đề
        </span>
        <span>
          <b>{course.document_count}</b> tài liệu
        </span>
        <span>
          <b>{course.class_count}</b> lớp
        </span>
      </span>
    </Link>
  );
}

function sum(list: Course[] | null | undefined, key: "question_count" | "exam_count" | "document_count" | "class_count"): number {
  return (list ?? []).reduce((total, item) => total + item[key], 0);
}

export default function CoursesPage() {
  useDocumentTitle("Học phần và câu hỏi");
  const navigate = useNavigate();
  const [params, setParams] = useSearchParams();
  const [creating, setCreating] = useState(params.get("tao") === "1");
  const { data, error, loading, reload } = useLoad(() => coursesApi.list());

  function close() {
    setCreating(false);
    if (params.get("tao")) setParams({}, { replace: true });
  }

  return (
    <div className="page page-wide">
      <header className="page-header page-header-row">
        <div>
          <h1 className="page-title">Học phần và câu hỏi</h1>
          <p className="page-intro">
            Mỗi học phần gồm ngân hàng câu hỏi, tài liệu tham khảo cho AI và các đề thi; câu hỏi được tái sử dụng qua nhiều học kỳ.
          </p>
        </div>
        <button type="button" className="btn btn-primary" onClick={() => setCreating(true)}>
          Tạo học phần
        </button>
      </header>

      <div className="page-split">
        <div className="page-split-main">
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
        <div className="course-grid">
          {data.map((course) => (
            <CourseCard key={course.id} course={course} />
          ))}
        </div>
      ) : (
        <EmptyState title="Chưa có học phần nào">
          Tạo học phần đầu tiên, ví dụ Cơ sở dữ liệu, rồi thêm câu hỏi bằng tay hoặc nhập từ Excel.{" "}
          <button type="button" className="text-button" onClick={() => setCreating(true)}>
            Tạo học phần
          </button>
        </EmptyState>
      )}
        </div>
        <aside className="page-split-aside">
          <SideSummary
            title="Tổng hợp"
            rows={[
              { label: "Học phần", value: (data ?? []).length },
              { label: "Câu hỏi", value: sum(data, "question_count") },
              { label: "Đề thi", value: sum(data, "exam_count") },
              { label: "Tài liệu cho AI", value: sum(data, "document_count") },
              { label: "Lớp đang sử dụng", value: sum(data, "class_count") },
            ]}
          />
          <StepList
            title="Chuẩn bị một học kỳ"
            steps={[
              { label: "Tạo học phần", done: (data ?? []).length > 0 },
              { label: "Thêm câu hỏi vào ngân hàng", done: sum(data, "question_count") > 0 },
              { label: "Nạp giáo trình cho AI", done: sum(data, "document_count") > 0 },
              { label: "Soạn đề thi", done: sum(data, "exam_count") > 0, to: "/de-thi/moi" },
              { label: "Gắn học phần cho lớp", done: sum(data, "class_count") > 0, to: "/lop-hoc" },
            ]}
          />
        </aside>
      </div>

      <Modal open={creating} title="Tạo học phần" sticky onClose={close}>
        <CourseForm
          initial={{ name: "", code: "" }}
          submitLabel="Tạo học phần"
          onCancel={close}
          onSubmit={async (values) => {
            const created = await coursesApi.create(values);
            navigate(`/hoc-phan/${created.id}`);
          }}
        />
      </Modal>
    </div>
  );
}
