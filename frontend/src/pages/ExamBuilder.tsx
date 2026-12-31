import { ArrowDown, ArrowUp, Shuffle, X } from "lucide-react";
import { useEffect, useMemo, useState } from "react";
import { Link, useNavigate, useParams, useSearchParams } from "react-router-dom";

import { errorText } from "../api";
import AssignDialog from "../components/AssignDialog";
import Button from "../components/Button";
import Confirm from "../components/Confirm";
import EmptyState from "../components/EmptyState";
import Modal from "../components/Modal";
import PageLoading from "../components/PageLoading";
import RichText from "../components/RichText";
import {
  coursesApi,
  DIFFICULTY_LABEL,
  examsApi,
  KIND_LABEL,
  points,
  questionsApi,
  type ExamDetail,
  type Kind,
  type Question,
} from "../lms";
import { normalize } from "../text";
import { useDocumentTitle } from "../useDocumentTitle";
import { useLoad } from "../useLoad";
import PageProblem, { InlineProblem } from "../components/PageProblem";

interface Item {
  question: Question;
  points: string;
}

interface Rule {
  chapter: string;
  difficulty: string;
  kind: string;
  count: string;
}

function parsePoints(value: string): number {
  return Number(value.replace(",", "."));
}

function MatrixDialog({
  courseId,
  chapters,
  exclude,
  hasPractice,
  onPicked,
  onClose,
}: {
  courseId: number;
  chapters: string[];
  exclude: number[];
  hasPractice: boolean;
  onPicked: (ids: number[], shortages: string[]) => void;
  onClose: () => void;
}) {
  const [rules, setRules] = useState<Rule[]>([{ chapter: "", difficulty: "", kind: "", count: "10" }]);
  const [withPractice, setWithPractice] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  function update(index: number, patch: Partial<Rule>) {
    setRules(rules.map((rule, i) => (i === index ? { ...rule, ...patch } : rule)));
  }

  async function pick() {
    const parsed = rules.map((rule) => ({
      chapter: rule.chapter || null,
      difficulty: rule.difficulty ? Number(rule.difficulty) : null,
      kind: (rule.kind || null) as Kind | null,
      count: Number(rule.count),
    }));
    if (parsed.some((rule) => !Number.isInteger(rule.count) || rule.count < 1 || rule.count > 100)) {
      setError("Số câu mỗi dòng từ 1 đến 100.");
      return;
    }
    setBusy(true);
    setError("");
    try {
      const result = await examsApi.pick(courseId, parsed, exclude, withPractice);
      onPicked(result.question_ids, result.shortages);
    } catch (caught) {
      setError(errorText(caught, "Không rút được câu hỏi."));
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="matrix">
      <p className="generate-note">
        Mỗi dòng là một phần của ma trận đề. Câu đã có trong đề sẽ không bị rút trùng. Bạn vẫn sửa được danh sách sau khi rút.
      </p>
      <table className="matrix-table">
        <thead>
          <tr>
            <th scope="col">Chương</th>
            <th scope="col">Độ khó</th>
            <th scope="col">Loại câu</th>
            <th scope="col">Số câu</th>
            <th scope="col">
              <span className="sr-only">Xoá dòng</span>
            </th>
          </tr>
        </thead>
        <tbody>
          {rules.map((rule, index) => (
            <tr key={index}>
              <td data-label="Chương">
                <select aria-label={`Chương, dòng ${index + 1}`} value={rule.chapter} onChange={(event) => update(index, { chapter: event.target.value })}>
                  <option value="">Mọi chương</option>
                  {chapters.map((chapter) => (
                    <option key={chapter} value={chapter}>
                      {chapter}
                    </option>
                  ))}
                </select>
              </td>
              <td data-label="Độ khó">
                <select aria-label={`Độ khó, dòng ${index + 1}`} value={rule.difficulty} onChange={(event) => update(index, { difficulty: event.target.value })}>
                  <option value="">Mọi mức</option>
                  {[1, 2, 3].map((level) => (
                    <option key={level} value={level}>
                      {DIFFICULTY_LABEL[level]}
                    </option>
                  ))}
                </select>
              </td>
              <td data-label="Loại câu">
                <select aria-label={`Loại câu, dòng ${index + 1}`} value={rule.kind} onChange={(event) => update(index, { kind: event.target.value })}>
                  <option value="">Mọi loại</option>
                  {(Object.keys(KIND_LABEL) as Kind[]).map((kind) => (
                    <option key={kind} value={kind}>
                      {KIND_LABEL[kind]}
                    </option>
                  ))}
                </select>
              </td>
              <td data-label="Số câu">
                <input
                  className="input input-small"
                  aria-label={`Số câu, dòng ${index + 1}`}
                  type="number"
                  min={1}
                  max={100}
                  inputMode="numeric"
                  value={rule.count}
                  onChange={(event) => update(index, { count: event.target.value })}
                />
              </td>
              <td>
                <button
                  type="button"
                  className="icon-button"
                  aria-label={`Xoá dòng ${index + 1}`}
                  disabled={rules.length === 1}
                  onClick={() => setRules(rules.filter((_, i) => i !== index))}
                >
                  <X className="ic" aria-hidden="true" />
                </button>
              </td>
            </tr>
          ))}
        </tbody>
      </table>
      <button
        type="button"
        className="text-button"
        onClick={() => setRules([...rules, { chapter: "", difficulty: "", kind: "", count: "5" }])}
      >
        Thêm dòng
      </button>
      {hasPractice && (
        <label className="check-inline matrix-practice">
          <input type="checkbox" checked={withPractice} onChange={(event) => setWithPractice(event.target.checked)} />
          Lấy cả câu đang cho sinh viên ôn, dù sinh viên có thể đã biết đáp án
        </label>
      )}
      {error && (
        <div className="alert alert-danger" role="alert">
          {error}
        </div>
      )}
      <div className="form-actions form-actions-end">
        <button type="button" className="btn btn-quiet" onClick={onClose}>
          Huỷ
        </button>
        <Button type="button" loading={busy} onClick={() => void pick()}>
          <Shuffle className="ic" aria-hidden="true" /> Rút câu hỏi
        </Button>
      </div>
    </div>
  );
}

function Builder({ courseId, exam }: { courseId: number; exam: ExamDetail | null }) {
  const navigate = useNavigate();
  const { data: course } = useLoad(() => coursesApi.get(courseId), [courseId]);
  const { data: bank, error: bankError, loading: bankLoading, reload: reloadBank } = useLoad(() => questionsApi.all(courseId).then((items) => ({ items, total: items.length })), [courseId]);
  const { data: chapters } = useLoad(() => coursesApi.chapters(courseId), [courseId]);
  const [title, setTitle] = useState(exam?.title ?? "");
  const [description, setDescription] = useState(exam?.description ?? "");
  const [items, setItems] = useState<Item[]>(
    exam?.items.map((item) => ({ question: item.question, points: String(Number(item.points)) })) ?? [],
  );
  const [filters, setFilters] = useState({ q: "", chapter: "", kind: "", difficulty: "" });
  const [pane, setPane] = useState<"exam" | "bank">("exam");
  const [dialog, setDialog] = useState<"matrix" | "assign" | "delete" | null>(null);
  const [notice, setNotice] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [dirty, setDirty] = useState(false);
  const locked = exam?.locked ?? false;

  useEffect(() => {
    if (!dirty) return;
    function warn(event: BeforeUnloadEvent) {
      event.preventDefault();
    }
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, [dirty]);

  const chosen = useMemo(() => new Set(items.map((item) => item.question.id)), [items]);
  const visible = useMemo(() => {
    const needle = normalize(filters.q);
    return (bank?.items ?? []).filter(
      (question) =>
        (!needle || normalize(`${question.content} ${question.chapter}`).includes(needle)) &&
        (!filters.chapter || question.chapter === filters.chapter) &&
        (!filters.kind || question.kind === filters.kind) &&
        (!filters.difficulty || question.difficulty === Number(filters.difficulty)),
    );
  }, [bank, filters]);

  const total = items.reduce((sum, item) => sum + (parsePoints(item.points) || 0), 0);
  const essays = items.filter((item) => item.question.kind === "essay").length;
  const known = items.filter((item) => item.question.practice).length;

  function change(next: Item[]) {
    setItems(next);
    setDirty(true);
  }

  function add(question: Question) {
    if (chosen.has(question.id) || locked) return;
    change([...items, { question, points: question.kind === "essay" ? "2" : "1" }]);
  }

  function move(index: number, delta: number) {
    const next = [...items];
    const [item] = next.splice(index, 1);
    next.splice(index + delta, 0, item);
    change(next);
  }

  function spread(totalPoints: number) {
    if (items.length === 0) return;
    const each = Math.floor((totalPoints / items.length) * 100) / 100;
    const last = Math.round((totalPoints - each * (items.length - 1)) * 100) / 100;
    change(items.map((item, index) => ({ ...item, points: String(index === items.length - 1 ? last : each) })));
  }

  async function save() {
    if (title.trim().length < 2) return setError("Nhập tên đề.");
    if (items.length === 0) return setError("Đề cần ít nhất một câu hỏi.");
    const bad = items.findIndex((item) => !(parsePoints(item.points) > 0) || parsePoints(item.points) > 100);
    if (bad >= 0) return setError(`Điểm câu ${bad + 1} phải lớn hơn 0 và không quá 100.`);
    setError("");
    setBusy(true);
    try {
      const payload = {
        title: title.trim(),
        description: description.trim(),
        items: items.map((item) => ({ question_id: item.question.id, points: Math.round(parsePoints(item.points) * 100) / 100 })),
      };
      const saved = exam ? await examsApi.update(exam.id, payload) : await examsApi.create(courseId, payload);
      setDirty(false);
      if (!exam) navigate(`/de-thi/${saved.id}?moi=1`, { replace: true });
      else setNotice("Đã lưu đề.");
    } catch (caught) {
      setError(errorText(caught, "Không lưu được đề."));
    } finally {
      setBusy(false);
    }
  }

  const byId = new Map((bank?.items ?? []).map((question) => [question.id, question]));

  return (
    <div className="page page-full">
      <nav className="breadcrumb" aria-label="Vị trí">
        <Link to="/de-thi">Đề thi</Link>
        <span aria-hidden="true">/</span>
        <span aria-current="page">{exam ? exam.title : "Soạn đề mới"}</span>
      </nav>

      <header className="builder-head">
        <div className="builder-title">
          <label className="sr-only" htmlFor="exam-title">
            Tên đề
          </label>
          <input
            id="exam-title"
            className="title-input"
            placeholder="Tên đề, ví dụ: Kiểm tra giữa kỳ"
            value={title}
            maxLength={200}
            onChange={(event) => {
              setTitle(event.target.value);
              setDirty(true);
            }}
          />
          <p className="page-intro">
            {course?.name ?? "…"}. {items.length} câu{essays ? `, ${essays} tự luận` : ""}, tổng{" "}
            <b className={Math.abs(total - 10) < 0.001 ? "" : "total-off"}>{points(total)} điểm</b>
          </p>
        </div>
        <div className="builder-actions">
          {exam && (
            <>
              <button type="button" className="btn btn-quiet" onClick={() => setDialog("delete")}>
                Xoá
              </button>
              <button
                type="button"
                className="btn btn-secondary"
                onClick={async () => {
                  const copy = await examsApi.copy(exam.id);
                  navigate(`/de-thi/${copy.id}`);
                }}
              >
                Nhân bản
              </button>
              <button type="button" className="btn btn-secondary" disabled={dirty} title={dirty ? "Lưu đề trước khi giao" : undefined} onClick={() => setDialog("assign")}>
                Giao cho lớp
              </button>
            </>
          )}
          <Button type="button" loading={busy} onClick={() => void save()}>
            {exam ? "Lưu đề" : "Tạo đề"}
          </Button>
        </div>
      </header>

      {locked && (
        <div className="alert" role="status">
          Đề đã có sinh viên làm nên không đổi câu hỏi hay điểm được, chỉ sửa được tên và mô tả. Bấm Nhân bản để soạn một phiên
          bản mới.
        </div>
      )}
      {notice && !dirty && (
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

      {!locked && <div className="pane-switch" role="tablist" aria-label="Khu vực">
        <button type="button" role="tab" aria-selected={pane === "exam"} onClick={() => setPane("exam")}>
          Đề ({items.length})
        </button>
        <button type="button" role="tab" aria-selected={pane === "bank"} onClick={() => setPane("bank")} disabled={locked}>
          Ngân hàng ({bank?.total ?? 0})
        </button>
      </div>}

      <div className={locked ? "builder is-locked" : "builder"}>
        <section className={pane === "exam" ? "builder-exam is-shown" : "builder-exam"} aria-label="Câu hỏi trong đề">
          {!locked && <div className="builder-toolbar">
            <button type="button" className="btn btn-secondary" onClick={() => setDialog("matrix")}>
              <Shuffle className="ic" aria-hidden="true" /> Rút câu theo ma trận
            </button>
            <button type="button" className="btn btn-quiet" disabled={items.length === 0} onClick={() => spread(10)}>
              Chia đều 10 điểm
            </button>
          </div>}
          <label className="filter">
            <span>Lời dặn cho sinh viên (không bắt buộc)</span>
            <textarea
              className="input textarea"
              rows={2}
              value={description}
              maxLength={2000}
              placeholder="Ví dụ: Được dùng tài liệu giấy. Câu nhiều đáp án phải chọn đủ mới có điểm."
              onChange={(event) => {
                setDescription(event.target.value);
                setDirty(true);
              }}
            />
          </label>
          {known > 0 && !locked && (
            <div className="alert" role="status">
              {known} câu trong đề đang cho sinh viên ôn nên có người đã biết đáp án. Giao bài xong, các câu này tự ẩn khỏi kho ôn tập tới khi thi xong.
            </div>
          )}
          {items.length === 0 ? (
            <EmptyState title="Đề chưa có câu nào">
              Chọn câu ở cột ngân hàng, hoặc dùng Rút câu theo ma trận để chọn theo chương và độ khó.
            </EmptyState>
          ) : (
            <ol className="exam-items">
              {items.map((item, index) => (
                <li key={item.question.id}>
                  <div className="exam-item">
                    <b className="exam-item-number">{index + 1}</b>
                    <span className="exam-item-text">
                      <RichText text={item.question.content} />
                      <small>
                        {KIND_LABEL[item.question.kind]}
                        {item.question.practice && <span className="practice-tag">Đang cho ôn</span>}
                      </small>
                    </span>
                    <label className="points-input">
                      <input
                        className="input"
                        inputMode="decimal"
                        value={item.points}
                        disabled={locked}
                        aria-label={`Điểm câu ${index + 1}`}
                        onChange={(event) => change(items.map((row, i) => (i === index ? { ...row, points: event.target.value } : row)))}
                      />
                      <span>điểm</span>
                    </label>
                    {!locked && (
                      <span className="exam-item-tools">
                        <button type="button" className="icon-button" aria-label={`Đưa câu ${index + 1} lên`} disabled={locked || index === 0} onClick={() => move(index, -1)}>
                          <ArrowUp className="ic" aria-hidden="true" />
                        </button>
                        <button
                          type="button"
                          className="icon-button"
                          aria-label={`Đưa câu ${index + 1} xuống`}
                          disabled={locked || index === items.length - 1}
                          onClick={() => move(index, 1)}
                        >
                          <ArrowDown className="ic" aria-hidden="true" />
                        </button>
                        <button
                          type="button"
                          className="icon-button"
                          aria-label={`Bỏ câu ${index + 1} khỏi đề`}
                          disabled={locked}
                          onClick={() => change(items.filter((_, i) => i !== index))}
                        >
                          <X className="ic" aria-hidden="true" />
                        </button>
                      </span>
                    )}
                  </div>
                </li>
              ))}
            </ol>
          )}
        </section>

        {!locked && <section className={pane === "bank" ? "builder-bank is-shown" : "builder-bank"} aria-label="Ngân hàng câu hỏi">
          <div className="builder-bank-filters">
            <input
              type="search"
              className="input"
              aria-label="Tìm trong ngân hàng"
              placeholder="Tìm trong ngân hàng"
              value={filters.q}
              onChange={(event) => setFilters({ ...filters, q: event.target.value })}
            />
            <select aria-label="Lọc theo chương" value={filters.chapter} onChange={(event) => setFilters({ ...filters, chapter: event.target.value })}>
              <option value="">Mọi chương</option>
              {(chapters ?? []).map((chapter) => (
                <option key={chapter} value={chapter}>
                  {chapter}
                </option>
              ))}
            </select>
            <select aria-label="Lọc theo loại câu" value={filters.kind} onChange={(event) => setFilters({ ...filters, kind: event.target.value })}>
              <option value="">Mọi loại</option>
              {(Object.keys(KIND_LABEL) as Kind[]).map((kind) => (
                <option key={kind} value={kind}>
                  {KIND_LABEL[kind]}
                </option>
              ))}
            </select>
            <select aria-label="Lọc theo độ khó" value={filters.difficulty} onChange={(event) => setFilters({ ...filters, difficulty: event.target.value })}>
              <option value="">Mọi mức</option>
              {[1, 2, 3].map((level) => (
                <option key={level} value={level}>
                  {DIFFICULTY_LABEL[level]}
                </option>
              ))}
            </select>
          </div>
          {bankError && !bank ? (
            <InlineProblem error={bankError} onRetry={() => void reloadBank()} />
          ) : bankLoading && !bank ? (
            <PageLoading inline />
          ) : visible.length === 0 ? (
            <p className="builder-empty">
              {bank?.total ? "Không có câu nào khớp bộ lọc." : "Ngân hàng của học phần này chưa có câu hỏi."}{" "}
              <Link to={`/hoc-phan/${courseId}`}>Mở ngân hàng câu hỏi</Link>
            </p>
          ) : (
            <ul className="bank-pick">
              {visible.map((question) => {
                const inExam = chosen.has(question.id);
                return (
                  <li key={question.id}>
                    <div className="exam-item">
                      <span className="exam-item-text">
                        <RichText text={question.content} />
                        <small>
                          {KIND_LABEL[question.kind]}, {DIFFICULTY_LABEL[question.difficulty].toLowerCase()}
                          {question.practice && <span className="practice-tag">Đang cho ôn</span>}
                        </small>
                      </span>
                      <button type="button" className={inExam ? "btn btn-quiet" : "btn btn-secondary"} disabled={inExam} onClick={() => add(question)}>
                        {inExam ? "Đã thêm" : "Thêm"}
                      </button>
                    </div>
                  </li>
                );
              })}
            </ul>
          )}
        </section>}
      </div>

      <Modal open={dialog === "matrix"} wide title="Rút câu hỏi theo ma trận" sticky onClose={() => setDialog(null)}>
        <MatrixDialog
          courseId={courseId}
          chapters={chapters ?? []}
          exclude={[...chosen]}
          hasPractice={(bank?.items ?? []).some((question) => question.practice)}
          onClose={() => setDialog(null)}
          onPicked={(ids, shortages) => {
            const picked = ids.map((qid) => byId.get(qid)).filter((question): question is Question => Boolean(question));
            change([...items, ...picked.map((question) => ({ question, points: question.kind === "essay" ? "2" : "1" }))]);
            setDialog(null);
            setPane("exam");
            setNotice(
              `Đã thêm ${picked.length} câu.${shortages.length ? ` Thiếu câu: ${shortages.join("; ")}.` : ""} Bấm Lưu đề để ghi nhận thay đổi.`,
            );
          }}
        />
      </Modal>

      {exam && (
        <Modal open={dialog === "assign"} title="Giao đề cho lớp" sticky onClose={() => setDialog(null)}>
          <AssignDialog
            exam={exam}
            onCancel={() => setDialog(null)}
            onDone={(assignment) => navigate(`/bai-giao/${assignment.id}?moi=1`)}
          />
        </Modal>
      )}

      {exam && (
        <Confirm
          open={dialog === "delete"}
          title="Xoá đề này?"
          action="Xoá đề"
          busyLabel="Đang xoá"
          danger
          onClose={() => setDialog(null)}
          onConfirm={async () => {
            await examsApi.remove(exam.id);
            navigate("/de-thi", { replace: true });
          }}
        >
          Câu hỏi vẫn còn trong ngân hàng. Không xoá được đề đã giao cho lớp.
        </Confirm>
      )}
    </div>
  );
}

function CoursePicker() {
  const navigate = useNavigate();
  const { data, error, loading, reload } = useLoad(() => coursesApi.list());
  if (loading && !data) return <PageLoading />;
  if (!data) return <PageProblem error={error} onRetry={() => void reload()} />;
  return (
    <div className="page">
      <nav className="breadcrumb" aria-label="Vị trí">
        <Link to="/de-thi">Đề thi</Link>
        <span aria-hidden="true">/</span>
        <span aria-current="page">Soạn đề mới</span>
      </nav>
      <header className="page-header">
        <h1 className="page-title">Soạn đề cho học phần nào?</h1>
        <p className="page-intro">Đề lấy câu hỏi từ ngân hàng của một học phần.</p>
      </header>
      {data.length > 0 ? (
        <ul className="pick-course">
          {data.map((course) => (
            <li key={course.id}>
              <button type="button" className="exam-row" onClick={() => navigate(`/de-thi/moi?hoc-phan=${course.id}`)}>
                <span className="exam-row-title">{course.name}</span>
                <span className="exam-row-meta">{course.question_count} câu hỏi</span>
              </button>
            </li>
          ))}
        </ul>
      ) : (
        <EmptyState title="Chưa có học phần nào">
          <Link to="/hoc-phan?tao=1">Tạo học phần</Link> và thêm câu hỏi trước khi soạn đề.
        </EmptyState>
      )}
    </div>
  );
}

export function NewExamPage() {
  useDocumentTitle("Soạn đề mới");
  const [params] = useSearchParams();
  const courseId = Number(params.get("hoc-phan"));
  if (!courseId) return <CoursePicker />;
  return <Builder key={`new-${courseId}`} courseId={courseId} exam={null} />;
}

export function EditExamPage() {
  const { id } = useParams();
  const examId = Number(id);
  const { data, error, loading, reload } = useLoad(() => examsApi.get(examId), [examId]);
  useDocumentTitle(data?.title ?? "Đề thi");
  if (loading && !data) return <PageLoading />;
  if (error?.status === 404 || !data) return <PageProblem error={error} onRetry={() => void reload()} />;
  return <Builder key={`${data.id}-${data.updated_at}`} courseId={data.course_id} exam={data} />;
}
