import type { ReactNode } from "react";
import { Link, useSearchParams } from "react-router-dom";

import ElementTile from "../components/ElementTile";
import EmptyState from "../components/EmptyState";
import PageLoading from "../components/PageLoading";
import { InlineProblem } from "../components/PageProblem";
import StudyMeter from "../components/StudyMeter";
import { practiceApi, reviewApi, siteApi, type PracticeCourse } from "../lms";
import { sessionLink } from "../practice";
import { useDocumentTitle } from "../useDocumentTitle";
import { useLoad } from "../useLoad";

type View = "hoc-phan" | "de-da-dong" | "de-mau";

const VIEWS: { id: View; label: string }[] = [
  { id: "hoc-phan", label: "Theo học phần" },
  { id: "de-da-dong", label: "Đề đã đóng" },
  { id: "de-mau", label: "Đề mẫu" },
];

function Courses({ items }: { items: PracticeCourse[] }) {
  return (
    <ul className="study-cards">
      {items.map((course) => (
        <li key={course.course_id} className="panel study-card">
          <Link className="study-card-head" to={`/on-tap/hoc-phan/${course.course_id}`}>
            <ElementTile subject={{ name: course.name }} size="md" />
            <span>
              <b>{course.name}</b>
              <span>{course.chapters.length > 1 ? `${course.chapters.length} chương, ${course.total} câu` : `${course.total} câu`}</span>
            </span>
          </Link>
          <StudyMeter done={course.done} wrong={course.wrong} total={course.total} />
          <div className="study-card-actions">
            <Link className="btn btn-primary" to={sessionLink(course.course_id, {})}>
              Ôn 10 câu
            </Link>
            <Link className="btn btn-secondary" to={`/on-tap/hoc-phan/${course.course_id}`}>
              Chọn chương
            </Link>
          </div>
        </li>
      ))}
    </ul>
  );
}

function SetRow({ title, meta, base }: { title: string; meta: string; base: string }) {
  return (
    <li className="try-item">
      <div className="try-item-text">
        <h2>{title}</h2>
        <p className="meta">{meta}</p>
      </div>
      <div className="try-item-actions">
        <Link className="btn btn-primary" to={`${base}/on-tap`}>
          Ôn từng câu
        </Link>
        <Link className="btn btn-secondary" to={`${base}/kiem-tra`}>
          Làm cả đề
        </Link>
      </div>
    </li>
  );
}

const INTRO: Record<View, string> = {
  "hoc-phan": "Mỗi lượt lấy câu ngẫu nhiên từ kho của giảng viên. Trả lời xong là biết đúng sai và xem lời giải, không tính điểm.",
  "de-da-dong": "Đề kiểm tra đã đóng mà giảng viên cho ôn lại. Làm lại bao nhiêu lần cũng được và không tính điểm.",
  "de-mau": "Đề chung cho mọi người, không thuộc lớp nào.",
};

export default function ReviewSetsPage() {
  useDocumentTitle("Ôn tập");
  const [params, setParams] = useSearchParams();
  const courses = useLoad(() => practiceApi.courses());
  const sets = useLoad(() => reviewApi.list());
  const samples = useLoad(() => siteApi.samples());
  const waiting = !courses.data && !courses.error;
  // Vào trang mà chưa chọn mục thì mở mục đang có cái để ôn.
  const natural: View = courses.data?.length || !sets.data?.length ? "hoc-phan" : "de-da-dong";
  const view = VIEWS.find((item) => item.id === params.get("muc"))?.id ?? natural;

  function shown(load: { data: unknown[] | null; error: Parameters<typeof InlineProblem>[0]["error"] | null; reload: () => Promise<void> }, empty: ReactNode, list: ReactNode) {
    if (load.error) return <InlineProblem error={load.error} onRetry={() => void load.reload()} />;
    if (!load.data) return <PageLoading inline />;
    return load.data.length ? list : empty;
  }

  return (
    <div className="page page-wide">
      <header className="page-header">
        <h1 className="page-title">Ôn tập</h1>
      </header>
      {waiting ? (
        <PageLoading inline />
      ) : (
        <>
          <div className="chip-row is-scroll" role="group" aria-label="Chọn nguồn câu hỏi">
            {VIEWS.map((item) => (
              <button key={item.id} type="button" className="chip" aria-pressed={view === item.id} onClick={() => setParams({ muc: item.id }, { replace: true })}>
                {item.label}
              </button>
            ))}
          </div>
          <p className="page-intro study-intro">{INTRO[view]}</p>
          {view === "hoc-phan" &&
            shown(
              courses,
              <EmptyState title="Chưa có học phần nào mở kho ôn tập">
                Khi giảng viên mở câu cho ôn, học phần sẽ hiện ở đây. Trong lúc chờ, bạn có thể làm{" "}
                <Link to="/on-tap?muc=de-mau">đề mẫu</Link>.
              </EmptyState>,
              <Courses items={courses.data ?? []} />,
            )}
          {view === "de-da-dong" &&
            shown(
              sets,
              <EmptyState title="Chưa có đề nào để ôn lại">Sau khi bài đóng, nếu giảng viên cho phép ôn lại, đề sẽ hiện ở đây kèm lời giải.</EmptyState>,
              <ul className="list-panel">
                {(sets.data ?? []).map((set) => (
                  <SetRow
                    key={set.assignment_id}
                    title={set.title}
                    meta={`${set.course_name ?? `Lớp ${set.class_name}`}, ${set.question_count} câu`}
                    base={`/on-tap/${set.assignment_id}`}
                  />
                ))}
              </ul>,
            )}
          {view === "de-mau" &&
            shown(
              samples,
              <EmptyState title="Chưa có đề mẫu">Quay lại sau nhé.</EmptyState>,
              <ul className="list-panel">
                {(samples.data ?? []).map((set) => (
                  <SetRow key={set.slug} title={set.title} meta={`${set.course}, ${set.question_count} câu, ${set.minutes} phút`} base={`/thi-thu/${set.slug}`} />
                ))}
              </ul>,
            )}
        </>
      )}
    </div>
  );
}
