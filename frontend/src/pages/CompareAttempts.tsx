import { useState } from "react";
import { Link, useParams } from "react-router-dom";

import PageLoading from "../components/PageLoading";
import VerdictForm, { VerdictPill } from "../components/VerdictForm";
import { assignmentsApi, dateTime, integrityApi, LETTERS, points, type ComparedAttempts, type IntegrityPerson } from "../lms";
import { useDocumentTitle } from "../useDocumentTitle";
import { useLoad } from "../useLoad";
import NotFoundPage from "./NotFound";

type Row = ComparedAttempts["answers"][number];
type View = "wrong" | "same" | "all";

function letters(row: Row, ids: number[]): string {
  return row.choices.flatMap((choice, index) => (ids.includes(choice.id) ? [LETTERS[index]] : [])).join(", ") || "Trống";
}

const isRight = (row: Row, ids: number[]) => row.choices.every((choice) => choice.is_correct === ids.includes(choice.id));

function Header({ person }: { person: IntegrityPerson }) {
  return (
    <div className="compare-person">
      <h2>{person.full_name}</h2>
      <p>
        {person.student_code || "Chưa có mã số"}
        {person.score10 !== null && `, ${points(person.score10)} điểm`}
      </p>
      <p>
        Làm từ {dateTime(person.started_at)}, nộp {dateTime(person.submitted_at)}
      </p>
      <Link to={`/bai-lam/${person.attempt_id}`}>Xem cả bài</Link>
    </div>
  );
}

export default function CompareAttemptsPage() {
  const params = useParams();
  const [id, first, second] = [Number(params.id), Number(params.first), Number(params.second)];
  const { data: item } = useLoad(() => assignmentsApi.get(id), [id]);
  const { data, error, loading, reload } = useLoad(() => integrityApi.compare(id, first, second), [id, first, second]);
  const [view, setView] = useState<View>("wrong");
  const [saved, setSaved] = useState(false);
  useDocumentTitle("So hai bài làm");

  if (loading && !data) return <PageLoading />;
  if (error?.status === 404 || error?.status === 422) return <NotFoundPage />;
  if (!data) {
    return (
      <div className="page">
        <div className="alert alert-danger" role="alert">
          {error?.message}{" "}
          <button type="button" className="text-button" onClick={() => void reload()}>
            Thử lại
          </button>
        </div>
      </div>
    );
  }
  const wrong = data.answers.filter((row) => row.same_wrong);
  const same = data.answers.filter((row) => row.same);
  const views: { id: View; label: string; rows: Row[] }[] = [
    { id: "wrong", label: "Cùng sai giống nhau", rows: wrong },
    { id: "same", label: "Chọn giống nhau", rows: same },
    { id: "all", label: "Tất cả câu trắc nghiệm", rows: data.answers },
  ];
  const rows = views.find((option) => option.id === view)!.rows;

  return (
    <div className="page page-full">
      <nav className="breadcrumb" aria-label="Vị trí">
        <Link to="/bai-giao">Bài đã giao</Link>
        <span aria-hidden="true">/</span>
        <Link to={`/bai-giao/${id}/doi-chieu`}>{item?.title ?? "Đối chiếu bài làm"}</Link>
        <span aria-hidden="true">/</span>
        <span aria-current="page">So hai bài</span>
      </nav>
      <h1 className="page-title compare-title">
        So hai bài làm {data.review && <VerdictPill verdict={data.review.verdict} />}
      </h1>
      <div className="compare-head panel">
        <Header person={data.first} />
        <Header person={data.second} />
      </div>

      <div className="chip-row" role="group" aria-label="Chọn câu cần xem">
        {views.map((option) => (
          <button key={option.id} type="button" className="chip" aria-pressed={view === option.id} onClick={() => setView(option.id)}>
            {option.label}
            <span className="chip-count">{option.rows.length}</span>
          </button>
        ))}
      </div>

      {rows.length === 0 ? (
        <p className="roster-empty">Không có câu nào thuộc nhóm này.</p>
      ) : (
        <ol className="compare-rows">
          {rows.map((row) => (
            <li key={row.question_id} className={row.same_wrong ? "is-same-wrong" : undefined}>
              <p className="compare-question">
                <b>Câu {row.position}.</b> {row.content}
              </p>
              <div className="compare-picks">
                {[row.first, row.second].map((ids, index) => (
                  <span key={index} className={ids.length === 0 ? "pick is-blank" : isRight(row, ids) ? "pick is-right" : "pick is-wrong"}>
                    <small>{(index === 0 ? data.first : data.second).full_name}</small>
                    <b>{letters(row, ids)}</b> {ids.length > 0 && (isRight(row, ids) ? "đúng" : "sai")}
                  </span>
                ))}
              </div>
              {row.same && (
                <p className="compare-share">
                  Cùng chọn: {row.choices.filter((choice) => row.first.includes(choice.id)).map((choice) => choice.content).join("; ")}.{" "}
                  <b>{Math.round(row.picked_share * 100)}%</b> cả lớp chọn như vậy.
                </p>
              )}
            </li>
          ))}
        </ol>
      )}

      <section className="panel compare-verdict" aria-label="Kết luận">
        <VerdictForm
          key={data.review?.at ?? "moi"}
          assignmentId={id}
          firstId={first}
          secondId={second}
          current={data.review}
          onSaved={() => {
            setSaved(true);
            void reload();
          }}
        />
        {saved && (
          <p className="form-status" role="status">
            Đã lưu kết luận. <Link to={`/bai-giao/${id}/doi-chieu`}>Về danh sách</Link>
          </p>
        )}
      </section>
    </div>
  );
}
