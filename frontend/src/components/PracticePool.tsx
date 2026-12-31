import { useState } from "react";
import { Link } from "react-router-dom";

import { errorText } from "../api";
import { practiceApi, type Course, type PracticePool } from "../lms";
import { chapterName } from "../practice";
import { useLoad } from "../useLoad";
import EmptyState from "./EmptyState";
import PageLoading from "./PageLoading";
import { InlineProblem } from "./PageProblem";
import RichText from "./RichText";
import { TwoPartBar } from "./StudyMeter";

const sum = (values: number[]) => values.reduce((total, value) => total + value, 0);

function Students({ pool }: { pool: PracticePool }) {
  return (
    <aside className="panel pool-students" aria-labelledby="sinh-vien-on">
      <h2 id="sinh-vien-on" className="section-title">
        Sinh viên ôn thế nào
      </h2>
      {pool.students === 0 ? (
        <p>Chưa có sinh viên nào ôn. Mở câu rồi nhắn lớp vào mục Ôn tập.</p>
      ) : (
        <p>
          <b>{pool.students.toLocaleString("vi-VN")}</b> sinh viên đã ôn, <b>{pool.answers.toLocaleString("vi-VN")}</b> lượt trả lời.
        </p>
      )}
      {pool.missed.length > 0 && (
        <>
          <h3 className="pool-missed-title">Câu nhiều người sai ở lần đầu</h3>
          <ol className="pool-missed">
            {pool.missed.map((item) => (
              <li key={item.question_id}>
                <span className="pool-missed-text">
                  <RichText text={item.content} />
                </span>
                <span>
                  {Math.round((1 - item.first_right) * item.students)}/{item.students} sinh viên sai
                  {item.chapter && `, ${item.chapter}`}
                </span>
              </li>
            ))}
          </ol>
        </>
      )}
    </aside>
  );
}

/** Thẻ Ôn tập của học phần: mở câu nào cho sinh viên ôn, và lớp đang ôn tới đâu. */
export default function PracticePoolTab({ course }: { course: Course }) {
  const { data, setData, error, loading, reload } = useLoad(() => practiceApi.pool(course.id), [course.id]);
  const [busy, setBusy] = useState("");
  const [failure, setFailure] = useState("");

  if (loading && !data) return <PageLoading inline />;
  if (!data) return error ? <InlineProblem error={error} onRetry={() => void reload()} /> : null;

  const total = sum(data.chapters.map((item) => item.total));
  const open = sum(data.chapters.map((item) => item.open));
  const hidden = sum(data.chapters.map((item) => item.hidden));

  async function change(value: boolean, chapter: string | null) {
    setBusy(`${value}|${chapter ?? "*"}`);
    setFailure("");
    try {
      setData(await practiceApi.open(course.id, value, chapter));
    } catch (caught) {
      setFailure(errorText(caught));
    } finally {
      setBusy("");
    }
  }

  const button = (value: boolean, chapter: string | null, label: string, name: string) => (
    <button
      type="button"
      className={value ? "btn btn-secondary" : "btn btn-quiet"}
      disabled={busy !== ""}
      aria-busy={busy === `${value}|${chapter ?? "*"}` || undefined}
      aria-label={`${label}: ${name}`}
      onClick={() => void change(value, chapter)}
    >
      {label}
    </button>
  );

  if (total === 0)
    return (
      <EmptyState title="Chưa có câu trắc nghiệm nào để cho ôn">
        Thêm câu ở <Link to={`/hoc-phan/${course.id}`}>ngân hàng câu hỏi</Link> trước. Câu tự luận không tự chấm được nên không vào kho ôn tập.
      </EmptyState>
    );

  return (
    <>
      <div className="pool-head">
        <p>
          Câu đã mở thì sinh viên mọi lớp của học phần ôn được, xem đáp án ngay và không tính điểm. Câu nằm trong bài chưa thi xong tự ẩn tới khi
          thi xong.
        </p>
        {open > 0 && button(false, null, "Đóng tất cả", "mọi chương")}
        {open < total && button(true, null, "Mở tất cả", "mọi chương")}
      </div>
      {failure && (
        <div className="alert alert-danger" role="alert">
          {failure}
        </div>
      )}
      <div className="study-layout">
        <Students pool={data} />
        <section aria-labelledby="chuong-cho-on">
          <h2 id="chuong-cho-on" className="sr-only">
            Các chương
          </h2>
          <ul className="list-panel study-chapters pool-chapters">
            {data.chapters.map((item) => (
              <li key={item.chapter}>
                <b>{chapterName(item.chapter)}</b>
                <div className="study-meter">
                  <TwoPartBar first={item.open - item.hidden} second={item.hidden} total={item.total} tone="hidden" />
                  <p>
                    {item.open === 0 ? `Chưa mở, có ${item.total} câu` : `Mở ${item.open}/${item.total} câu`}
                    {item.hidden > 0 && (
                      <>
                        , <em>{item.hidden === item.open ? "đang ẩn vì sắp thi" : `${item.hidden} câu ẩn vì sắp thi`}</em>
                      </>
                    )}
                  </p>
                </div>
                <div className="pool-buttons">
                  {item.open > 0 && button(false, item.chapter, "Đóng", chapterName(item.chapter))}
                  {item.open < item.total && button(true, item.chapter, item.open ? "Mở hết" : "Mở chương", chapterName(item.chapter))}
                </div>
              </li>
            ))}
          </ul>
          <p className="pool-note" aria-live="polite">
            {open === 0 ? "Chưa mở câu nào." : `Đang mở ${open}/${total} câu trắc nghiệm${hidden ? `, ${hidden} câu tạm ẩn` : ""}.`} Muốn mở từng câu, bấm vào câu đó trong thẻ Câu hỏi.
          </p>
        </section>
      </div>
    </>
  );
}
