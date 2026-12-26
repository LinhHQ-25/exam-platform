import { FileSpreadsheet, FileUp, FileText, Sparkles, Trash2, Upload } from "lucide-react";
import { useEffect, useRef, useState, type FormEvent } from "react";
import { Link, useNavigate, useParams, useSearchParams } from "react-router-dom";

import { ApiError, download, errorText } from "../api";
import Button from "../components/Button";
import Confirm from "../components/Confirm";
import { Donut } from "../components/Charts";
import ElementTile from "../components/ElementTile";
import EmptyState from "../components/EmptyState";
import Modal from "../components/Modal";
import PageLoading from "../components/PageLoading";
import QuestionCard from "../components/QuestionCard";
import QuestionEditor, { EMPTY_QUESTION } from "../components/QuestionEditor";
import {
  coursesApi,
  dateTime,
  DIFFICULTY_LABEL,
  documentsApi,
  examsApi,
  KIND_LABEL,
  points,
  questionsApi,
  savedText,
  toQuestionInput,
  type Course,
  type Kind,
  type Question,
  type QuestionInput,
} from "../lms";
import { useDocumentTitle } from "../useDocumentTitle";
import { useLoad } from "../useLoad";
import { CourseForm } from "./Courses";
import PastePanel from "../components/quick/PastePanel";
import PageProblem, { InlineProblem } from "../components/PageProblem";

type Tab = "cau-hoi" | "de-thi" | "tai-lieu" | "cai-dat";
const PAGE = 30;

function ImportDialog({ course, onDone, onClose }: { course: Course; onDone: (count: number) => void; onClose: () => void }) {
  const [file, setFile] = useState<File | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [rows, setRows] = useState<ApiError["errors"]>([]);

  async function submit(event: FormEvent) {
    event.preventDefault();
    if (!file) {
      setError("Chọn tệp Excel cần nhập.");
      return;
    }
    setBusy(true);
    setError("");
    setRows([]);
    try {
      const result = await questionsApi.import(course.id, file);
      onDone(result.created);
    } catch (caught) {
      if (caught instanceof ApiError) setRows(caught.errors);
      setError(errorText(caught, "Không nhập được tệp. Thử lại."));
    } finally {
      setBusy(false);
    }
  }

  return (
    <form className="import-form" onSubmit={submit} noValidate>
      <ol className="import-steps">
        <li>
          <b>Tải tệp mẫu.</b> Mỗi dòng một câu: chương, độ khó, loại câu, nội dung, các phương án A đến F, đáp án đúng (ví dụ B
          hoặc A, C), lời giải và barem cho câu tự luận.
          <button
            type="button"
            className="btn btn-secondary btn-small"
            onClick={() => void download("/questions/import-template", "mau-nhap-cau-hoi.xlsx")}
          >
            <FileSpreadsheet className="ic" aria-hidden="true" /> Tải tệp mẫu
          </button>
        </li>
        <li>
          <b>Chọn tệp đã điền.</b> Nếu tệp có dòng lỗi, hệ thống không nhập câu nào và chỉ rõ các dòng cần
          sửa, tránh trùng lặp khi nhập lại.
          <label className="file-pick">
            <Upload className="ic" aria-hidden="true" />
            <span>{file ? file.name : "Chọn tệp .xlsx"}</span>
            <input
              type="file"
              accept=".xlsx,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"
              onChange={(event) => setFile(event.target.files?.[0] ?? null)}
            />
          </label>
        </li>
      </ol>
      {error && (
        <div className="alert alert-danger" role="alert">
          {error}
        </div>
      )}
      {rows.length > 0 && (
        <ul className="import-errors">
          {rows.map((row, index) => (
            <li key={index}>
              <b>{row.field}</b>
              <span>{row.message}</span>
            </li>
          ))}
        </ul>
      )}
      <div className="form-actions form-actions-end">
        <button type="button" className="btn btn-quiet" onClick={onClose}>
          Huỷ
        </button>
        <Button type="submit" loading={busy}>
          Nhập câu hỏi
        </Button>
      </div>
    </form>
  );
}

function GenerateDialog({
  course,
  chapters,
  aiEnabled,
  onSaved,
  onClose,
}: {
  course: Course;
  chapters: string[];
  aiEnabled: boolean;
  onSaved: () => void;
  onClose: () => void;
}) {
  const [form, setForm] = useState({ chapter: "", topic: "", kind: "single" as Kind, difficulty: 2, count: 5 });
  const [drafts, setDrafts] = useState<QuestionInput[]>([]);
  const [editing, setEditing] = useState<number | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [saved, setSaved] = useState(0);

  if (!aiEnabled) {
    return (
      <div className="ai-off">
        <p>
          AI chưa được bật trên máy chủ. Thêm khoá API vào tệp <code>.env</code> theo hướng dẫn trong README (mục Bật AI), khởi
          động lại máy chủ rồi quay lại đây.
        </p>
        <div className="form-actions form-actions-end">
          <button type="button" className="btn btn-secondary" onClick={onClose}>
            Đóng
          </button>
        </div>
      </div>
    );
  }

  async function generate(event: FormEvent) {
    event.preventDefault();
    setBusy(true);
    setError("");
    try {
      setDrafts(await questionsApi.generate(course.id, form));
      setEditing(null);
    } catch (caught) {
      setError(errorText(caught, "AI chưa soạn được. Thử lại."));
    } finally {
      setBusy(false);
    }
  }

  async function save(index: number, values: QuestionInput) {
    await questionsApi.create(course.id, values);
    setDrafts((current) => current.filter((_, i) => i !== index));
    setEditing(null);
    setSaved((value) => value + 1);
    onSaved();
  }

  return (
    <div className="generate">
      <form className="generate-form" onSubmit={generate} noValidate>
        <p className="generate-note">
          AI sử dụng tài liệu của học phần để soạn câu hỏi nháp. Giảng viên rà soát, chỉnh sửa rồi lưu vào ngân hàng.
        </p>
        <div className="form-row">
          <label className="filter">
            <span>Chương</span>
            <input
              className="input"
              list="generate-chapters"
              value={form.chapter}
              onChange={(event) => setForm({ ...form, chapter: event.target.value })}
              placeholder="Để trống nếu không giới hạn"
            />
            <datalist id="generate-chapters">
              {chapters.map((chapter) => (
                <option key={chapter} value={chapter} />
              ))}
            </datalist>
          </label>
          <label className="filter">
            <span>Chủ đề cần hỏi</span>
            <input
              className="input"
              value={form.topic}
              maxLength={500}
              onChange={(event) => setForm({ ...form, topic: event.target.value })}
              placeholder="Ví dụ: phép kết nối ngoài"
            />
          </label>
        </div>
        <div className="form-row form-row-3">
          <label className="filter">
            <span>Loại câu</span>
            <select value={form.kind} onChange={(event) => setForm({ ...form, kind: event.target.value as Kind })}>
              {(Object.keys(KIND_LABEL) as Kind[]).map((kind) => (
                <option key={kind} value={kind}>
                  {KIND_LABEL[kind]}
                </option>
              ))}
            </select>
          </label>
          <label className="filter">
            <span>Độ khó</span>
            <select value={form.difficulty} onChange={(event) => setForm({ ...form, difficulty: Number(event.target.value) })}>
              {[1, 2, 3].map((level) => (
                <option key={level} value={level}>
                  {DIFFICULTY_LABEL[level]}
                </option>
              ))}
            </select>
          </label>
          <label className="filter">
            <span>Số câu</span>
            <select value={form.count} onChange={(event) => setForm({ ...form, count: Number(event.target.value) })}>
              {[3, 5, 8, 10].map((count) => (
                <option key={count} value={count}>
                  {count} câu
                </option>
              ))}
            </select>
          </label>
        </div>
        {error && (
          <div className="alert alert-danger" role="alert">
            {error}
          </div>
        )}
        <div className="form-actions">
          <Button type="submit" loading={busy}>
            <Sparkles className="ic" aria-hidden="true" />
            {busy ? "Đang tạo câu hỏi, quá trình có thể mất khoảng 30 giây" : drafts.length ? "Soạn lại" : "Soạn nháp"}
          </Button>
          {saved > 0 && <span className="form-status">Đã lưu {saved} câu vào ngân hàng</span>}
        </div>
      </form>

      {drafts.length > 0 && (
        <ol className="draft-list" aria-label="Bản nháp AI soạn">
          {drafts.map((draft, index) => (
            <li key={`${index}-${draft.content.slice(0, 20)}`}>
              {editing === index ? (
                <QuestionEditor
                  initial={draft}
                  chapters={chapters}
                  submitLabel="Lưu vào ngân hàng"
                  onCancel={() => setEditing(null)}
                  onSave={(values) => save(index, values)}
                />
              ) : (
                <QuestionCard
                  question={draft}
                  actions={
                    <>
                      <button type="button" className="btn btn-quiet btn-small" onClick={() => setDrafts(drafts.filter((_, i) => i !== index))}>
                        Bỏ
                      </button>
                      <button type="button" className="btn btn-secondary btn-small" onClick={() => setEditing(index)}>
                        Sửa
                      </button>
                      <button
                        type="button"
                        className="btn btn-primary btn-small"
                        onClick={() => void save(index, draft).catch((caught) => setError(errorText(caught)))}
                      >
                        Lưu vào ngân hàng
                      </button>
                    </>
                  }
                />
              )}
            </li>
          ))}
        </ol>
      )}
    </div>
  );
}

function BankStats({ courseId, version }: { courseId: number; version: number }) {
  const { data } = useLoad(() => questionsApi.figures(courseId), [courseId, version]);
  if (!data?.total) return null;
  const chapters = data.chapters.map((item): [string, number] => [item.chapter || "Chưa ghi chương", item.count]).sort((a, b) => a[0].localeCompare(b[0], "vi", { numeric: true }));
  const maxChapter = Math.max(...chapters.map(([, count]) => count));
  const levels = data.difficulties;
  const kinds = (Object.keys(KIND_LABEL) as Kind[]).map((kind, index) => ({ kind, count: data.kinds[index] ?? 0 }));
  const kindColors: Record<Kind, string> = { single: "var(--accent)", multiple: "#74bbad", essay: "#ffd877" };
  return (
    <aside className="bank-stats">
      <section className="panel">
        <h2 className="panel-title">Theo loại câu</h2>
        <div className="kind-donut">
          <Donut parts={kinds.map((item) => ({ value: item.count, color: kindColors[item.kind] }))} size={104} label={String(data.total)} sub="câu" />
          <ul className="legend">
            {kinds.map((item) => (
              <li key={item.kind}>
                <i style={{ background: kindColors[item.kind] }} />
                {KIND_LABEL[item.kind]}
                <b>{item.count}</b>
              </li>
            ))}
          </ul>
        </div>
      </section>
      <section className="panel">
        <h2 className="panel-title">Theo độ khó</h2>
        <div className="level-bar" aria-hidden="true">
          {levels.map((count, index) =>
            count ? <span key={index} className={`level-${index + 1}`} style={{ flexGrow: count }} /> : null,
          )}
        </div>
        <ul className="legend legend-row">
          {levels.map((count, index) => (
            <li key={index}>
              <i className={`level-${index + 1}`} />
              {DIFFICULTY_LABEL[index + 1]}
              <b>{count}</b>
            </li>
          ))}
        </ul>
      </section>
      <section className="panel">
        <h2 className="panel-title">Theo chương</h2>
        <ul className="bank-bars">
          {chapters.map(([chapter, count]) => (
            <li key={chapter}>
              <span className="bank-bars-row">
                <span className="bank-bars-name" title={chapter}>
                  {chapter}
                </span>
                <span className="bank-bars-track">
                  <span style={{ width: `${(count / maxChapter) * 100}%`, background: "var(--accent)" }} />
                </span>
                <span className="bank-bars-value">{count}</span>
              </span>
            </li>
          ))}
        </ul>
      </section>
    </aside>
  );
}

/** Lấy cả đề từ tệp Word hoặc dán vào, xem trước rồi đưa vào ngân hàng với cùng một chương và độ khó. */
function WordDialog({ course, chapters, onClose, onDone }: { course: Course; chapters: string[]; onClose: () => void; onDone: (count: number) => void }) {
  const [chapter, setChapter] = useState("");
  const [difficulty, setDifficulty] = useState("2");
  return (
    <div className="word-import">
      <div className="form-row">
        <label className="filter">
          <span>Chương</span>
          <input className="input" list="chuong-nhap-word" maxLength={150} placeholder="Áp dụng cho mọi câu trong lần nhập này" value={chapter} onChange={(event) => setChapter(event.target.value)} />
          <datalist id="chuong-nhap-word">
            {chapters.map((item) => (
              <option key={item} value={item} />
            ))}
          </datalist>
        </label>
        <label className="filter">
          <span>Độ khó</span>
          <select value={difficulty} onChange={(event) => setDifficulty(event.target.value)}>
            {[1, 2, 3].map((level) => (
              <option key={level} value={level}>
                {DIFFICULTY_LABEL[level]}
              </option>
            ))}
          </select>
        </label>
      </div>
      <PastePanel
        action="vào ngân hàng"
        skipUnfinished
        onCancel={onClose}
        onAdd={async (questions) => {
          const { created } = await questionsApi.createMany(
            course.id,
            questions.map((question) => ({
              // Ngân hàng không có loại trả lời ngắn: lưu thành tự luận, đáp án nằm ở phần gợi ý.
              kind: question.kind === "short" ? "essay" : question.kind,
              chapter: chapter.trim(),
              difficulty: Number(difficulty),
              content: question.text,
              images: question.images,
              explanation: question.kind === "short" ? [`Đáp án: ${question.accepts.join(" hoặc ")}`, question.explanation].filter(Boolean).join("\n") : question.explanation,
              rubric: "",
              choices: question.options.map((option, index) => ({ content: option, is_correct: question.answers.includes(index + 1) })),
            })),
          );
          onDone(created);
        }}
      />
    </div>
  );
}

function QuestionsTab({ course, onChanged }: { course: Course; onChanged: () => void }) {
  const [filters, setFilters] = useState({ q: "", chapter: "", kind: "", difficulty: "", archived: false });
  const [query, setQuery] = useState("");
  const [items, setItems] = useState<Question[]>([]);
  const [total, setTotal] = useState(0);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [dialog, setDialog] = useState<"new" | "import" | "word" | "ai" | Question | null>(null);
  const [removing, setRemoving] = useState<Question | null>(null);
  const [notice, setNotice] = useState("");
  const { data: chapters, reload: reloadChapters } = useLoad(() => coursesApi.chapters(course.id), [course.id]);
  const { data: ai } = useLoad(() => documentsApi.aiStatus());

  useEffect(() => {
    const timer = window.setTimeout(() => setFilters((current) => ({ ...current, q: query })), 300);
    return () => window.clearTimeout(timer);
  }, [query]);

  const turn = useRef(0);

  async function load(offset = 0) {
    const mine = (turn.current += 1); // đổi bộ lọc nhanh thì chỉ nhận kết quả của lần lọc cuối
    setLoading(true);
    setError("");
    try {
      const page = await questionsApi.list(course.id, {
        q: filters.q,
        chapter: filters.chapter || undefined,
        kind: (filters.kind || undefined) as Kind | undefined,
        difficulty: filters.difficulty ? Number(filters.difficulty) : undefined,
        archived: filters.archived,
        offset,
        limit: PAGE,
      });
      if (mine !== turn.current) return;
      setItems((current) => (offset === 0 ? page.items : [...current, ...page.items]));
      setTotal(page.total);
    } catch (caught) {
      if (mine === turn.current) setError(errorText(caught, "Không tải được câu hỏi."));
    } finally {
      if (mine === turn.current) setLoading(false);
    }
  }

  useEffect(() => {
    void load(0);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [filters, course.id]);

  const [version, setVersion] = useState(0);

  function refresh(message = "") {
    setNotice(message);
    setVersion((value) => value + 1);
    void load(0);
    void reloadChapters();
    onChanged();
  }

  const editing = dialog && typeof dialog === "object" ? dialog : null;
  const hasFilter = Boolean(filters.q || filters.chapter || filters.kind || filters.difficulty);

  return (
    <>
      <div className="bank-actions">
        <button type="button" className="btn btn-primary" onClick={() => setDialog("new")}>
          Thêm câu hỏi
        </button>
        <button type="button" className="btn btn-secondary" onClick={() => setDialog("word")}>
          <FileUp className="ic" aria-hidden="true" /> Nhập từ Word
        </button>
        <button type="button" className="btn btn-secondary" onClick={() => setDialog("import")}>
          <FileSpreadsheet className="ic" aria-hidden="true" /> Nhập từ Excel
        </button>
        <button type="button" className="btn btn-secondary" onClick={() => setDialog("ai")}>
          <Sparkles className="ic" aria-hidden="true" /> AI soạn nháp
        </button>
      </div>

      <div className="bank-layout">
      <div className="bank-main">
      <div className="bank-filters" role="search">
        <label className="bank-search">
          <span className="sr-only">Tìm câu hỏi</span>
          <input
            type="search"
            className="input"
            placeholder="Tìm theo nội dung hoặc chương"
            value={query}
            onChange={(event) => setQuery(event.target.value)}
          />
        </label>
        <label className="filter filter-inline">
          <span>Chương</span>
          <select value={filters.chapter} onChange={(event) => setFilters({ ...filters, chapter: event.target.value })}>
            <option value="">Tất cả</option>
            {(chapters ?? []).map((chapter) => (
              <option key={chapter} value={chapter}>
                {chapter}
              </option>
            ))}
          </select>
        </label>
        <label className="filter filter-inline">
          <span>Loại</span>
          <select value={filters.kind} onChange={(event) => setFilters({ ...filters, kind: event.target.value })}>
            <option value="">Tất cả</option>
            {(Object.keys(KIND_LABEL) as Kind[]).map((kind) => (
              <option key={kind} value={kind}>
                {KIND_LABEL[kind]}
              </option>
            ))}
          </select>
        </label>
        <label className="filter filter-inline">
          <span>Độ khó</span>
          <select value={filters.difficulty} onChange={(event) => setFilters({ ...filters, difficulty: event.target.value })}>
            <option value="">Tất cả</option>
            {[1, 2, 3].map((level) => (
              <option key={level} value={level}>
                {DIFFICULTY_LABEL[level]}
              </option>
            ))}
          </select>
        </label>
        <label className="check-inline">
          <input
            type="checkbox"
            checked={filters.archived}
            onChange={(event) => setFilters({ ...filters, archived: event.target.checked })}
          />
          Câu đã lưu trữ
        </label>
      </div>

      {notice && (
        <div className="alert alert-success alert-dismissible" role="status">
          <span>{notice}</span>
          <button type="button" className="text-button" onClick={() => setNotice("")}>
            Ẩn
          </button>
        </div>
      )}
      {error && (
        <div className="alert alert-danger" role="alert">
          {error}
        </div>
      )}

      <p className="bank-count" aria-live="polite">
        {loading && items.length === 0 ? "Đang tải…" : `${total} câu${hasFilter ? " khớp bộ lọc" : ""}`}
      </p>

      {!loading && items.length === 0 ? (
        filters.archived ? (
          <EmptyState title="Không có câu nào trong lưu trữ">Câu hỏi đã dùng trong đề khi bị xoá sẽ được lưu tại đây.</EmptyState>
        ) : hasFilter ? (
          <EmptyState title="Không có câu nào khớp">Thử bỏ bớt bộ lọc hoặc đổi từ khoá.</EmptyState>
        ) : (
          <EmptyState title="Ngân hàng câu hỏi còn trống">
            Thêm từng câu, lấy cả đề từ tệp Word, nhập từ tệp Excel mẫu, hoặc tải giáo trình lên để AI soạn nháp.
          </EmptyState>
        )
      ) : (
        <ul className="bank-list">
          {items.map((question) => (
            <li key={question.id}>
              <QuestionCard
                question={question}
                meta={question.used_in_exams > 0 && <span className="q-used">Dùng trong {question.used_in_exams} đề</span>}
                actions={
                  question.archived ? (
                    <button
                      type="button"
                      className="btn btn-secondary btn-small"
                      onClick={() =>
                        void questionsApi
                          .restore(question.id)
                          .then(() => refresh("Đã khôi phục câu hỏi về ngân hàng."))
                          .catch((caught) => setError(errorText(caught)))
                      }
                    >
                      Khôi phục
                    </button>
                  ) : (
                    <>
                      <button type="button" className="btn btn-quiet btn-small btn-quiet-danger" onClick={() => setRemoving(question)}>
                        Xoá
                      </button>
                      <button type="button" className="btn btn-secondary btn-small" onClick={() => setDialog(question)}>
                        Sửa
                      </button>
                    </>
                  )
                }
              />
            </li>
          ))}
        </ul>
      )}
      {items.length < total && (
        <div className="load-more">
          <Button variant="secondary" loading={loading} onClick={() => void load(items.length)}>
            Xem thêm {Math.min(PAGE, total - items.length)} câu
          </Button>
        </div>
      )}
      </div>
      <BankStats courseId={course.id} version={version} />
      </div>

      <Modal open={dialog === "new" || editing !== null} wide sticky title={editing ? "Sửa câu hỏi" : "Thêm câu hỏi"} onClose={() => setDialog(null)}>
        <QuestionEditor
          key={editing ? editing.id : "new"}
          initial={editing ? toQuestionInput(editing) : { ...EMPTY_QUESTION, chapter: filters.chapter }}
          chapters={chapters ?? []}
          submitLabel={editing ? "Lưu thay đổi" : "Lưu câu hỏi"}
          allowAddAnother={!editing}
          onCancel={() => setDialog(null)}
          onSave={async (values, again) => {
            const saved = editing ? await questionsApi.update(editing.id, values) : await questionsApi.create(course.id, values);
            if (!again) setDialog(null);
            refresh(editing ? savedText(saved) : "Đã thêm câu hỏi.");
          }}
        />
      </Modal>

      <Modal open={dialog === "word"} wide sticky title="Nhập câu hỏi từ Word" onClose={() => setDialog(null)}>
        <WordDialog
          course={course}
          chapters={chapters ?? []}
          onClose={() => setDialog(null)}
          onDone={(count) => {
            setDialog(null);
            refresh(`Đã thêm ${count} câu hỏi.`);
          }}
        />
      </Modal>

      <Modal open={dialog === "import"} wide sticky title="Nhập câu hỏi từ Excel" onClose={() => setDialog(null)}>
        <ImportDialog
          course={course}
          onClose={() => setDialog(null)}
          onDone={(count) => {
            setDialog(null);
            refresh(`Đã nhập ${count} câu hỏi.`);
          }}
        />
      </Modal>

      <Modal open={dialog === "ai"} wide sticky title="AI soạn câu hỏi nháp" onClose={() => setDialog(null)}>
        <GenerateDialog
          course={course}
          chapters={chapters ?? []}
          aiEnabled={ai?.enabled ?? false}
          onClose={() => setDialog(null)}
          onSaved={() => refresh("")}
        />
      </Modal>

      <Confirm
        open={removing !== null}
        title="Xoá câu hỏi?"
        action="Xoá câu hỏi"
        busyLabel="Đang xoá"
        danger
        onClose={() => setRemoving(null)}
        onConfirm={async () => {
          await questionsApi.remove(removing!.id);
          const archived = removing!.used_in_exams > 0;
          setRemoving(null);
          refresh(archived ? "Câu hỏi đã được chuyển vào lưu trữ." : "Đã xoá câu hỏi.");
        }}
      >
        {removing && removing.used_in_exams > 0
          ? "Câu hỏi đang được sử dụng trong đề nên sẽ được chuyển vào lưu trữ thay vì xoá, bảo đảm bài làm cũ vẫn tra cứu được."
          : "Câu hỏi sẽ bị xoá khỏi ngân hàng. Không thể hoàn tác."}
      </Confirm>
    </>
  );
}

function ExamsTab({ course }: { course: Course }) {
  const { data, error, loading, reload } = useLoad(() => examsApi.list(course.id), [course.id]);
  if (loading && !data) return <PageLoading inline />;
  if (error) return <InlineProblem error={error} onRetry={() => void reload()} />;
  return (
    <>
      <div className="bank-actions">
        <Link className="btn btn-primary" to={`/de-thi/moi?hoc-phan=${course.id}`}>
          Soạn đề mới
        </Link>
      </div>
      {data && data.length > 0 ? (
        <ul className="exam-list">
          {data.map((exam) => (
            <li key={exam.id}>
              <Link to={`/de-thi/${exam.id}`} className="exam-row">
                <span className="exam-row-title">{exam.title}</span>
                <span className="exam-row-meta">
                  {exam.question_count} câu{exam.essay_count ? `, ${exam.essay_count} tự luận` : ""}, {points(exam.total_points)} điểm
                </span>
                <span className="exam-row-side">
                  {exam.assignment_count ? `Đã giao ${exam.assignment_count} lần` : "Chưa giao"}
                </span>
              </Link>
            </li>
          ))}
        </ul>
      ) : (
        <EmptyState title="Học phần chưa có đề">Soạn đề bằng cách chọn câu từ ngân hàng hoặc rút ngẫu nhiên theo chương và độ khó.</EmptyState>
      )}
    </>
  );
}

function DocumentsTab({ course, onChanged }: { course: Course; onChanged: () => void }) {
  const { data, error, loading, reload } = useLoad(() => documentsApi.list(course.id), [course.id]);
  const { data: ai } = useLoad(() => documentsApi.aiStatus());
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  const [failure, setFailure] = useState("");
  const inputRef = useRef<HTMLInputElement>(null);

  async function upload(file: File) {
    setBusy(true);
    setFailure("");
    setMessage("");
    try {
      const document = await documentsApi.upload(course.id, file);
      setMessage(`Đã nạp ${document.filename}: ${document.char_count.toLocaleString("vi-VN")} ký tự, chia thành ${document.chunk_count} đoạn.`);
      void reload();
      onChanged();
    } catch (caught) {
      setFailure(errorText(caught, "Không tải được tài liệu."));
    } finally {
      setBusy(false);
      if (inputRef.current) inputRef.current.value = "";
    }
  }

  return (
    <div className="docs">
      <div className={ai?.enabled ? "ai-banner is-on" : "ai-banner"}>
        <Sparkles className="ic" aria-hidden="true" />
        <div>
          <p className="ai-banner-title">{ai?.enabled ? "AI đang bật" : "AI chưa bật"}</p>
          <p>
            {ai?.enabled
              ? `Dùng mô hình ${ai.model}. AI tìm đoạn tài liệu liên quan để chấm tự luận và soạn câu hỏi nháp.`
              : "Tài liệu đã được lưu và sẽ được sử dụng khi dịch vụ AI được kích hoạt."}
          </p>
        </div>
      </div>

      <div className="docs-upload">
        <label className={busy ? "file-pick is-busy" : "file-pick"}>
          <Upload className="ic" aria-hidden="true" />
          <span>{busy ? "Đang đọc tài liệu…" : "Tải giáo trình, đề cương, slide (.pdf, .docx, .txt, .md)"}</span>
          <input
            ref={inputRef}
            type="file"
            accept=".pdf,.docx,.txt,.md"
            disabled={busy}
            onChange={(event) => {
              const file = event.target.files?.[0];
              if (file) void upload(file);
            }}
          />
        </label>
        <p className="filter-hint">Tối đa 15 MB mỗi tệp. Không hỗ trợ PDF dạng ảnh quét.</p>
      </div>
      {message && (
        <div className="alert alert-success" role="status">
          {message}
        </div>
      )}
      {failure && (
        <div className="alert alert-danger" role="alert">
          {failure}
        </div>
      )}
      {loading && !data ? (
        <PageLoading inline />
      ) : error ? (
        <InlineProblem error={error} onRetry={() => void reload()} />
      ) : data && data.length > 0 ? (
        <ul className="doc-list">
          {data.map((document) => (
            <li key={document.id}>
              <FileText className="ic" aria-hidden="true" />
              <span className="doc-name">{document.filename}</span>
              <span className="doc-meta">
                {document.char_count.toLocaleString("vi-VN")} ký tự, {document.chunk_count} đoạn, nạp {dateTime(document.created_at)}
              </span>
              <button
                type="button"
                className="icon-button"
                aria-label={`Xoá ${document.filename}`}
                onClick={async () => {
                  await documentsApi.remove(document.id);
                  void reload();
                  onChanged();
                }}
              >
                <Trash2 className="ic" aria-hidden="true" />
              </button>
            </li>
          ))}
        </ul>
      ) : (
        <EmptyState title="Chưa có tài liệu">Tài liệu bám sát nội dung giảng dạy giúp AI chấm bài và soạn câu hỏi chính xác hơn.</EmptyState>
      )}
    </div>
  );
}

export default function CourseDetailPage() {
  const { id } = useParams();
  const courseId = Number(id);
  const navigate = useNavigate();
  const [params, setParams] = useSearchParams();
  const { data, error, loading, reload, setData } = useLoad(() => coursesApi.get(courseId), [courseId]);
  const [deleting, setDeleting] = useState(false);
  const [saved, setSaved] = useState(false);
  useDocumentTitle(data?.name ?? "Học phần");

  if (loading && !data) return <PageLoading />;
  if (error?.status === 404 || !data) return <PageProblem error={error} onRetry={() => void reload()} />;

  const tabs: { id: Tab; label: string }[] = [
    { id: "cau-hoi", label: `Ngân hàng câu hỏi (${data.question_count})` },
    { id: "de-thi", label: `Đề thi (${data.exam_count})` },
    { id: "tai-lieu", label: `Tài liệu cho AI (${data.document_count})` },
    { id: "cai-dat", label: "Cài đặt" },
  ];
  const tab = tabs.find((item) => item.id === params.get("tab"))?.id ?? "cau-hoi";

  return (
    <div className="page page-wide">
      <nav className="breadcrumb" aria-label="Vị trí">
        <Link to="/hoc-phan">Học phần</Link>
        <span aria-hidden="true">/</span>
        <span aria-current="page">{data.name}</span>
      </nav>
      <header className="course-head">
        <ElementTile subject={{ name: data.name }} size="md" />
        <div>
          {data.code && <p className="course-code">{data.code}</p>}
          <h1 className="page-title">{data.name}</h1>
          <p className="page-intro">
            {data.question_count} câu hỏi, {data.exam_count} đề, dùng cho {data.class_count} lớp học phần
          </p>
        </div>
      </header>

      <div className="tabs" role="tablist" aria-label="Nội dung học phần">
        {tabs.map((item) => (
          <button
            key={item.id}
            type="button"
            role="tab"
            id={`tab-${item.id}`}
            aria-selected={tab === item.id}
            aria-controls={`panel-${item.id}`}
            onClick={() => setParams(item.id === "cau-hoi" ? {} : { tab: item.id }, { replace: true })}
          >
            {item.label}
          </button>
        ))}
      </div>

      <section className="tab-panel" role="tabpanel" id={`panel-${tab}`} aria-labelledby={`tab-${tab}`}>
        {tab === "cau-hoi" && <QuestionsTab course={data} onChanged={() => void reload()} />}
        {tab === "de-thi" && <ExamsTab course={data} />}
        {tab === "tai-lieu" && <DocumentsTab course={data} onChanged={() => void reload()} />}
        {tab === "cai-dat" && (
          <div className="settings">
            <section className="settings-block" aria-labelledby="thong-tin-hp">
              <h2 id="thong-tin-hp" className="block-title">
                Thông tin học phần
              </h2>
              {saved && (
                <div className="alert alert-success" role="status">
                  Đã lưu.
                </div>
              )}
              <CourseForm
                initial={{ name: data.name, code: data.code }}
                submitLabel="Lưu thay đổi"
                onSubmit={async (values) => {
                  setData(await coursesApi.update(data.id, values));
                  setSaved(true);
                }}
              />
            </section>
            <section className="settings-block danger-zone" aria-labelledby="xoa-hp">
              <h2 id="xoa-hp" className="block-title">
                Xoá học phần
              </h2>
              <p>Xoá cả ngân hàng câu hỏi, tài liệu và đề của học phần. Không xoá được khi đã có đề giao cho lớp.</p>
              <button type="button" className="btn btn-danger-outline" onClick={() => setDeleting(true)}>
                Xoá học phần
              </button>
            </section>
          </div>
        )}
      </section>

      <Confirm
        open={deleting}
        title={`Xoá học phần ${data.name}?`}
        action="Xoá vĩnh viễn"
        busyLabel="Đang xoá"
        danger
        onClose={() => setDeleting(false)}
        onConfirm={async () => {
          await coursesApi.remove(data.id);
          navigate("/hoc-phan", { replace: true });
        }}
      >
        {data.question_count} câu hỏi, {data.exam_count} đề và {data.document_count} tài liệu sẽ bị xoá vĩnh viễn.
      </Confirm>
    </div>
  );
}
