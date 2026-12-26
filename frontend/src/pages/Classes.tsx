import { useEffect, useRef, useState, type FormEvent } from "react";
import { Link, useNavigate, useSearchParams } from "react-router-dom";

import { ApiError } from "../api";
import { useAuth } from "../auth";
import Button from "../components/Button";
import ClassTable from "../components/ClassCover";
import EmptyState from "../components/EmptyState";
import { TextField } from "../components/Field";
import Modal from "../components/Modal";
import PageLoading from "../components/PageLoading";
import {
  classesApi,
  currentSchoolYear,
  currentTerm,
  formatSchoolYear,
  schoolYearOptions,
  TERM_LABEL,
  type ClassInput,
} from "../classes";
import { coursesApi } from "../lms";
import { useDocumentTitle } from "../useDocumentTitle";
import { useLoad } from "../useLoad";
import { SideNotes, SideSummary } from "../components/SideSummary";

export function ClassForm({
  initial,
  submitLabel,
  busyLabel,
  onSubmit,
  onCancel,
}: {
  initial: ClassInput;
  submitLabel: string;
  busyLabel: string;
  onSubmit: (data: ClassInput) => Promise<void>;
  onCancel?: () => void;
}) {
  const [values, setValues] = useState(initial);
  const [nameError, setNameError] = useState("");
  const [formError, setFormError] = useState("");
  const [busy, setBusy] = useState(false);
  const nameRef = useRef<HTMLInputElement>(null);
  const { data: courses } = useLoad(() => coursesApi.list());

  async function handleSubmit(event: FormEvent) {
    event.preventDefault();
    setFormError("");
    if (!values.name.trim()) {
      setNameError("Nhập tên lớp.");
      nameRef.current?.focus();
      return;
    }
    setNameError("");
    setBusy(true);
    try {
      await onSubmit({ ...values, name: values.name.trim() });
    } catch (error) {
      setFormError(error instanceof ApiError ? error.message : "Không lưu được. Thử lại.");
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
        label="Tên lớp"
        hint="Ví dụ: DHKHMT19A hoặc Nhóm 3, thứ Hai, tiết 1–3."
        value={values.name}
        maxLength={100}
        onChange={(event) => setValues({ ...values, name: event.target.value })}
        error={nameError}
      />
      <label className="filter">
        <span>Học phần</span>
        <select
          value={values.course_id ?? ""}
          onChange={(event) => setValues({ ...values, course_id: event.target.value ? Number(event.target.value) : null })}
        >
          <option value="">Chưa gắn học phần</option>
          {(courses ?? []).map((course) => (
            <option key={course.id} value={course.id}>
              {course.code ? `${course.code}, ` : ""}
              {course.name}
            </option>
          ))}
        </select>
        <small className="filter-hint">
          Gắn học phần giúp chọn nhanh đề thi khi giao bài. Chưa có học phần? <Link to="/hoc-phan?tao=1">Tạo học phần</Link>
        </small>
      </label>
      <div className="form-row">
        <label className="filter">
          <span>Học kỳ</span>
          <select value={values.term} onChange={(event) => setValues({ ...values, term: Number(event.target.value) })}>
            {Object.entries(TERM_LABEL).map(([value, label]) => (
              <option key={value} value={value}>
                {label}
              </option>
            ))}
          </select>
        </label>
        <label className="filter">
          <span>Năm học</span>
          <select value={values.school_year} onChange={(event) => setValues({ ...values, school_year: event.target.value })}>
            {[...new Set([...schoolYearOptions(), values.school_year])].map((year) => (
              <option key={year} value={year}>
                {formatSchoolYear(year)}
              </option>
            ))}
          </select>
        </label>
      </div>
      <div className="form-actions form-actions-end">
        {onCancel && (
          <button type="button" className="btn btn-quiet" onClick={onCancel}>
            Huỷ
          </button>
        )}
        <Button type="submit" loading={busy}>
          {busy ? busyLabel : submitLabel}
        </Button>
      </div>
    </form>
  );
}

function JoinBox({ onJoined }: { onJoined: (message: string) => void }) {
  const [params, setParams] = useSearchParams();
  const [code, setCode] = useState(params.get("ma") ?? "");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (params.get("ma")) inputRef.current?.focus();
  }, [params]);

  async function handleSubmit(event: FormEvent) {
    event.preventDefault();
    const value = code.trim();
    if (value.length < 4) {
      setError("Nhập mã lớp gồm 6 ký tự.");
      inputRef.current?.focus();
      return;
    }
    setError("");
    setBusy(true);
    try {
      const joined = await classesApi.join(value);
      setCode("");
      if (params.get("ma")) setParams({}, { replace: true });
      onJoined(`Đã vào lớp ${joined.name} của ${joined.teacher_name}.`);
    } catch (caught) {
      setError(caught instanceof ApiError ? caught.message : "Không vào được lớp. Thử lại.");
      inputRef.current?.focus();
    } finally {
      setBusy(false);
    }
  }

  return (
    <form className="join-box" onSubmit={handleSubmit} noValidate>
      <div className="join-box-text">
        <h2>Vào lớp mới</h2>
        <p>Mã lớp gồm 6 ký tự do giảng viên cung cấp.</p>
      </div>
      <div className="join-box-form">
        <TextField
          ref={inputRef}
          label="Mã lớp"
          value={code}
          onChange={(event) => setCode(event.target.value.toUpperCase().replace(/\s/g, ""))}
          maxLength={10}
          autoComplete="off"
          autoCapitalize="characters"
          spellCheck={false}
          className="input code-input"
          error={error}
        />
        <Button type="submit" loading={busy}>
          {busy ? "Đang vào lớp" : "Vào lớp"}
        </Button>
      </div>
    </form>
  );
}

export default function ClassesPage() {
  useDocumentTitle("Lớp học phần");
  const { user } = useAuth();
  const navigate = useNavigate();
  const [params, setParams] = useSearchParams();
  const [creating, setCreating] = useState(params.get("tao") === "1");
  const [notice, setNotice] = useState("");
  const { data, error, loading, reload } = useLoad(() => classesApi.list());
  if (!user) return null;
  const isTeacher = user.role === "teacher";
  const active = (data ?? []).filter((item) => !item.archived);
  const archived = (data ?? []).filter((item) => item.archived);

  function closeCreate() {
    setCreating(false);
    if (params.get("tao")) setParams({}, { replace: true });
  }

  return (
    <div className="page page-wide">
      <header className="page-header page-header-row">
        <div>
          <h1 className="page-title">Lớp học phần</h1>
          <p className="page-intro">
            {isTeacher
              ? "Mỗi lớp có một mã tham gia riêng. Sinh viên dùng mã để vào lớp, sau đó giảng viên giao đề cho lớp."
              : "Các lớp học phần bạn đang theo học. Bài được giao hiển thị trong từng lớp và tại mục Bài được giao."}
          </p>
        </div>
        {isTeacher && (
          <button type="button" className="btn btn-primary" onClick={() => setCreating(true)}>
            Tạo lớp
          </button>
        )}
      </header>

      {!isTeacher && (
        <JoinBox
          onJoined={(message) => {
            setNotice(message);
            void reload();
          }}
        />
      )}

      {notice && (
        <div className="alert alert-success" role="status">
          {notice}
        </div>
      )}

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
      ) : active.length > 0 ? (
        <section aria-label="Danh sách lớp">
          {!isTeacher && <h2 className="section-title">Lớp của tôi ({active.length})</h2>}
          <ClassTable items={active} isTeacher={isTeacher} />
        </section>
      ) : isTeacher ? (
        <EmptyState title="Bạn chưa có lớp nào">
          Tạo lớp đầu tiên, sau đó gửi mã lớp cho sinh viên.{" "}
          <button type="button" className="text-button" onClick={() => setCreating(true)}>
            Tạo lớp
          </button>
        </EmptyState>
      ) : (
        <EmptyState title="Bạn chưa tham gia lớp nào">Nhập mã lớp ở ô phía trên để vào lớp đầu tiên.</EmptyState>
      )}
      {archived.length > 0 && (
        <details className="archived-classes">
          <summary>Lớp đã lưu trữ ({archived.length})</summary>
          <ClassTable items={archived} isTeacher={isTeacher} />
        </details>
      )}
        </div>
        <aside className="page-split-aside">
          {isTeacher ? (
            <>
              <SideSummary
                title="Tổng hợp"
                rows={[
                  { label: "Lớp đang dạy", value: active.length },
                  { label: "Sinh viên", value: active.reduce((total, item) => total + item.student_count, 0) },
                  { label: "Lớp chưa gắn học phần", value: active.filter((item) => !item.course_id).length },
                ]}
              />
              <SideNotes
                title="Mời sinh viên vào lớp"
                items={[
                  "Mở lớp, sao chép mã lớp hoặc đường dẫn mời.",
                  "Gửi cho sinh viên qua kênh liên lạc của lớp.",
                  "Sinh viên đăng nhập và nhập mã để tham gia; danh sách cập nhật ngay.",
                ]}
              />
            </>
          ) : (
            <SideNotes
              title="Tham gia lớp học phần"
              items={[
                "Nhận mã lớp gồm 6 ký tự từ giảng viên.",
                "Nhập mã vào ô Vào lớp mới ở đầu trang.",
                "Bài được giao sẽ hiển thị trong lớp và tại mục Bài được giao.",
              ]}
            />
          )}
        </aside>
      </div>

      {isTeacher && (
        <Modal open={creating} title="Tạo lớp học phần" sticky onClose={closeCreate}>
          <ClassForm
            initial={{ name: "", course_id: null, term: currentTerm(), school_year: currentSchoolYear() }}
            submitLabel="Tạo lớp"
            busyLabel="Đang tạo lớp"
            onCancel={closeCreate}
            onSubmit={async (values) => {
              const created = await classesApi.create(values);
              setCreating(false);
              navigate(`/lop-hoc/${created.id}?moi=1`);
            }}
          />
        </Modal>
      )}
    </div>
  );
}
