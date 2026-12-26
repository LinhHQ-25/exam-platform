import { Check, ChevronDown, Download, TriangleAlert } from "lucide-react";
import { useState } from "react";
import { Link, useParams } from "react-router-dom";

import { download, errorText } from "../api";
import AssignmentTabs from "../components/AssignmentTabs";
import EmptyState from "../components/EmptyState";
import Modal from "../components/Modal";
import PageLoading from "../components/PageLoading";
import QuestionEditor from "../components/QuestionEditor";
import {
  assignmentsApi,
  coursesApi,
  DIFFICULTY_LABEL,
  KIND_LABEL,
  LETTERS,
  plainText,
  points,
  questionsApi,
  savedText,
  toQuestionInput,
  type AssignmentStats,
  type Question,
  type QuestionStat,
} from "../lms";
import { useDocumentTitle } from "../useDocumentTitle";
import { useLoad } from "../useLoad";
import RichText from "../components/RichText";
import Figures from "../components/Figures";
import { hasMath } from "../richText";
import PageProblem from "../components/PageProblem";

type Order = "exam" | "hard" | "flagged";

const FLAG_LABEL: Record<QuestionStat["flags"][number]["code"], string> = {
  negative: "Kiểm tra đáp án",
  distractor: "Phương án nhiễu mạnh",
  hard: "Quá khó",
  easy: "Quá dễ",
  weak: "Ít phân biệt",
};

const percent = (value: number) => `${Math.round(value * 100)}%`;
// Câu quá dễ thường có chủ đích, nên không xếp vào nhóm cần xem lại.
const needsReview = (question: QuestionStat) => question.flags.some((flag) => flag.code !== "easy");

function Histogram({ stats }: { stats: AssignmentStats }) {
  const max = Math.max(1, ...stats.histogram);
  return (
    <figure className="histogram">
      <div className="histogram-plot">
        <ol>
        {stats.histogram.map((count, index) => {
          const range = `${index}–${index + 1}`;
          return (
            <li key={index} tabIndex={0} aria-label={`${range} điểm: ${count} sinh viên`}>
              <span className="histogram-bar" style={{ height: `${(count / max) * 100}%` }}>
                {count > 0 && <b aria-hidden="true">{count}</b>}
              </span>
              <span className="histogram-tip" aria-hidden="true">
                {count} sinh viên ({percent(stats.scored ? count / stats.scored : 0)})
              </span>
            </li>
          );
        })}
        </ol>
        <span className="histogram-pass" style={{ left: `${stats.pass_mark * 10}%` }} aria-hidden="true">
          Đạt từ {points(stats.pass_mark)}
        </span>
      </div>
      <div className="histogram-axis" aria-hidden="true">
        {Array.from({ length: 11 }, (_, index) => (
          <span key={index} style={{ left: `${index * 10}%` }}>
            {index}
          </span>
        ))}
      </div>
      <figcaption>
        Thang 10. Thấp nhất {points(stats.lowest)}, cao nhất {points(stats.highest)}, trung vị {points(stats.median)}.
      </figcaption>
    </figure>
  );
}

function QuestionRow({ question, submitted, onEdit }: { question: QuestionStat; submitted: number; onEdit: () => void }) {
  const main = question.flags[0];
  return (
    <li>
      <details className="item-stat">
        <summary>
          <span className="item-stat-number">{question.position}</span>
          <span className="item-stat-text">
            <span className="item-stat-content">{plainText(question.content, 150)}</span>
            <span className="item-stat-meta">
              {[question.chapter, KIND_LABEL[question.kind], DIFFICULTY_LABEL[question.difficulty]].filter(Boolean).join(", ")}
            </span>
          </span>
          <span className="item-stat-ease">
            <span className="item-stat-label">Đạt điểm</span>
            {question.ease !== null ? (
              <>
                <b>{percent(question.ease)}</b>
                <span className="item-track">
                  <span style={{ width: percent(question.ease) }} />
                </span>
              </>
            ) : (
              <span className="muted">Chưa có</span>
            )}
          </span>
          <span className="item-stat-power">
            <span className="item-stat-label">Phân biệt</span>
            {question.discrimination !== null ? <b>{points(question.discrimination)}</b> : <span className="muted">–</span>}
          </span>
          <span className="item-stat-flag">
            {main && <span className={`status-pill status-${main.code === "easy" ? "muted" : "warn"}`}>{FLAG_LABEL[main.code]}</span>}
          </span>
          <ChevronDown className="ic item-stat-arrow" aria-hidden="true" />
        </summary>
        <div className="item-stat-body">
          {(question.content.length > 150 || hasMath(question.content)) && (
            <p className="q-content">
              <RichText text={question.content} />
            </p>
          )}
          <Figures images={question.images} label={`câu ${question.position}`} />
          {question.choices.length > 0 ? (
            <ol className="choice-bars">
              {question.choices.map((choice, index) => (
                <li key={choice.id} className={choice.is_correct ? "is-correct" : undefined}>
                  <span className="q-letter">{LETTERS[index]}</span>
                  <span className="choice-bars-text">
                    <RichText text={choice.content} />
                    {choice.is_correct && (
                      <span className="choice-bars-key">
                        <Check className="ic ic-small" aria-hidden="true" /> Đáp án
                      </span>
                    )}
                  </span>
                  <span className="item-track">
                    <span style={{ width: percent(submitted ? choice.count / submitted : 0) }} />
                  </span>
                  <span className="choice-bars-count">
                    {choice.count} ({percent(submitted ? choice.count / submitted : 0)})
                  </span>
                </li>
              ))}
            </ol>
          ) : (
            <p className="muted">
              Trung bình {question.ease !== null ? points(Math.round(question.ease * Number(question.points) * 100) / 100) : "–"}/{points(question.points)} điểm,
              tính trên {question.answered} bài đã duyệt.
            </p>
          )}
          {question.blank > 0 && <p className="muted">{question.blank} sinh viên bỏ trống.</p>}
          {question.flags.map((flag) => (
            <p key={flag.code} className="item-stat-note">
              {flag.text}
            </p>
          ))}
          <button type="button" className="btn btn-secondary btn-small item-stat-edit" onClick={onEdit}>
            {question.kind === "essay" ? "Sửa câu hỏi" : "Sửa câu hỏi hoặc đáp án"}
          </button>
        </div>
      </details>
    </li>
  );
}

export default function AssignmentStatsPage() {
  const { id } = useParams();
  const assignmentId = Number(id);
  const { data: item, error, loading, reload: reloadItem } = useLoad(() => assignmentsApi.get(assignmentId), [assignmentId]);
  const { data: stats, error: statsError, reload } = useLoad(() => assignmentsApi.stats(assignmentId), [assignmentId]);
  const [order, setOrder] = useState<Order>("exam");
  const [actionError, setActionError] = useState("");
  const [editing, setEditing] = useState<{ question: Question; chapters: string[] } | null>(null);
  const [notice, setNotice] = useState("");

  async function openEditor(questionId: number) {
    setActionError("");
    setNotice("");
    try {
      const question = await questionsApi.get(questionId);
      setEditing({ question, chapters: await coursesApi.chapters(question.course_id) });
    } catch (caught) {
      setActionError(errorText(caught, "Không mở được câu hỏi."));
    }
  }
  useDocumentTitle(item ? `Phân tích: ${item.title}` : "Phân tích đề");

  if (loading && !item) return <PageLoading />;
  if (error?.status === 404 || !item) return <PageProblem error={error} onRetry={() => void reloadItem()} />;

  const flagged = stats?.questions.filter(needsReview) ?? [];
  const questions =
    order === "flagged"
      ? flagged
      : order === "hard"
        ? [...(stats?.questions ?? [])].sort((a, b) => (a.ease ?? 2) - (b.ease ?? 2))
        : (stats?.questions ?? []);
  const orders: { id: Order; label: string; count?: number }[] = [
    { id: "exam", label: "Theo thứ tự đề" },
    { id: "hard", label: "Khó nhất trước" },
    { id: "flagged", label: "Cần xem lại", count: flagged.length },
  ];

  return (
    <div className="page page-full">
      <nav className="breadcrumb" aria-label="Vị trí">
        <Link to="/bai-giao">Bài đã giao</Link>
        <span aria-hidden="true">/</span>
        <Link to={`/bai-giao/${item.id}`}>{item.title}</Link>
        <span aria-hidden="true">/</span>
        <span aria-current="page">Phân tích đề</span>
      </nav>

      <header className="monitor-head">
        <div>
          <h1 className="page-title">{item.title}</h1>
          <p className="page-intro">
            Lớp {item.class_name}. {item.question_count} câu, {points(item.total_points)} điểm. <Link to={`/de-thi/${item.exam_id}`}>Xem đề</Link>
          </p>
        </div>
        <div className="monitor-actions">
          <button
            type="button"
            className="btn btn-secondary btn-small"
            onClick={() =>
              void download(`/assignments/${item.id}/export`, `bang-diem-${item.class_name}-${item.id}.xlsx`).catch((caught) => setActionError(errorText(caught)))
            }
          >
            <Download className="ic" aria-hidden="true" /> Xuất Excel
          </button>
        </div>
      </header>
      <AssignmentTabs id={item.id} />

      {(actionError || statsError) && (
        <div className="alert alert-danger" role="alert">
          {actionError || statsError?.message}{" "}
          {statsError && (
            <button type="button" className="text-button" onClick={() => void reload()}>
              Thử lại
            </button>
          )}
        </div>
      )}

      {notice && (
        <div className="alert alert-success" role="status">
          {notice}
        </div>
      )}

      {!stats ? (
        !statsError && <PageLoading inline />
      ) : stats.submitted === 0 ? (
        <EmptyState title="Chưa có bài nộp">Phổ điểm và thống kê từng câu được tính ngay khi có sinh viên nộp bài.</EmptyState>
      ) : (
        <>
          {stats.scored < stats.submitted && (
            <div className="alert alert-dismissible" role="status">
              <span>
                {stats.submitted - stats.scored} bài còn câu tự luận chờ duyệt nên chưa tính vào phổ điểm.
              </span>
              <Link className="btn btn-secondary btn-small" to={`/bai-giao/${item.id}`}>
                Duyệt tự luận
              </Link>
            </div>
          )}
          <dl className="stat-tiles stat-tiles-plain">
            <div>
              <dt>Điểm trung bình</dt>
              <dd>{stats.mean !== null ? points(stats.mean) : "–"}</dd>
            </div>
            <div>
              <dt>Đạt từ {points(stats.pass_mark)} điểm</dt>
              <dd>
                {stats.pass_count}
                <small>/{stats.scored}</small>
              </dd>
            </div>
            <div>
              <dt>Độ lệch chuẩn</dt>
              <dd>{stats.deviation !== null ? points(stats.deviation) : "–"}</dd>
            </div>
            <div>
              <dt>Thời gian làm trung bình</dt>
              <dd>
                {stats.average_minutes !== null ? points(Math.round(stats.average_minutes)) : "–"}
                <small> phút</small>
              </dd>
            </div>
          </dl>

          <div className="stats-grid">
            <section className="panel" aria-labelledby="pho-diem">
              <div className="panel-head">
                <h2 id="pho-diem" className="panel-title">
                  Phổ điểm
                </h2>
                <span className="panel-note">{stats.scored} bài đã chấm xong</span>
              </div>
              {stats.scored > 0 ? <Histogram stats={stats} /> : <p className="panel-empty">Chưa có bài nào chấm xong.</p>}
            </section>
            <section className="panel" aria-labelledby="theo-chuong">
              <div className="panel-head">
                <h2 id="theo-chuong" className="panel-title">
                  Mức đạt theo chương
                </h2>
              </div>
              <ul className="chapter-bars">
                {[...stats.chapters]
                  .sort((a, b) => a.ease - b.ease)
                  .map((chapter) => (
                    <li key={chapter.chapter}>
                      <span className="chapter-bars-name">
                        {chapter.chapter} <small>{chapter.question_count} câu</small>
                      </span>
                      <b>{percent(chapter.ease)}</b>
                      <span className="item-track">
                        <span style={{ width: percent(chapter.ease) }} />
                      </span>
                    </li>
                  ))}
              </ul>
              {stats.chapters.length > 1 && <p className="panel-note">Chương sinh viên còn yếu nằm trên cùng.</p>}
            </section>
          </div>

          <section aria-labelledby="tung-cau">
            <h2 id="tung-cau" className="section-title">
              Từng câu hỏi
            </h2>
            <div className="chip-row" role="group" aria-label="Sắp xếp câu hỏi">
              {orders.map((option) => (
                <button key={option.id} type="button" className="chip" aria-pressed={order === option.id} onClick={() => setOrder(option.id)}>
                  {option.id === "flagged" && <TriangleAlert className="ic ic-small" aria-hidden="true" />}
                  {option.label}
                  {option.count !== undefined && <span className="chip-count">{option.count}</span>}
                </button>
              ))}
            </div>
            {questions.length === 0 ? (
              <p className="roster-empty">Không có câu nào cần xem lại.</p>
            ) : (
              <ol className="item-stats">
                {questions.map((question) => (
                  <QuestionRow key={question.question_id} question={question} submitted={stats.submitted} onEdit={() => void openEditor(question.question_id)} />
                ))}
              </ol>
            )}
            <details className="stats-help">
              <summary>Cách đọc các chỉ số</summary>
              <p>
                <b>Đạt điểm:</b> điểm trung bình của câu chia cho điểm tối đa. Dưới 30% là quá khó, trên 90% là quá dễ.
              </p>
              <p>
                <b>Phân biệt:</b> tỉ lệ đạt điểm của 27% sinh viên điểm cao nhất trừ 27% điểm thấp nhất. Từ 0,2 trở lên là chấp nhận được. Giá trị âm thường
                do đáp án sai hoặc câu hỏi gây hiểu nhầm. Chỉ tính khi có từ {stats.min_for_discrimination} bài đã chấm xong.
              </p>
              <p>
                <b>Độ tin cậy của đề (Cronbach alpha):</b>{" "}
                {stats.reliability !== null ? `${points(stats.reliability)}. Từ 0,7 trở lên là tốt với bài kiểm tra trên lớp.` : `chưa đủ dữ liệu, cần từ ${stats.min_for_discrimination} bài đã chấm xong.`}
              </p>
            </details>
          </section>
        </>
      )}

      <Modal open={editing !== null} wide title="Sửa câu hỏi" sticky onClose={() => setEditing(null)}>
        {editing && (
          <>
            <p className="alert editor-note">
              Đổi đáp án đúng thì mọi bài đã nộp có câu này được chấm lại ngay, ở tất cả các lớp dùng chung đề. Câu bạn đã sửa điểm tay được giữ nguyên.
            </p>
            <QuestionEditor
              key={editing.question.id}
              initial={toQuestionInput(editing.question)}
              chapters={editing.chapters}
              submitLabel="Lưu thay đổi"
              onCancel={() => setEditing(null)}
              onSave={async (values) => {
                const saved = await questionsApi.update(editing.question.id, values);
                setEditing(null);
                setNotice(savedText(saved));
                void reload();
              }}
            />
          </>
        )}
      </Modal>
    </div>
  );
}
