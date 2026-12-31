import { Check, X } from "lucide-react";
import { useEffect, useRef } from "react";
import { Link, Navigate, useParams, useSearchParams } from "react-router-dom";

import { AppealRequest } from "../components/AppealBox";
import { ScoreSlip } from "../components/Bubbles";
import PageLoading from "../components/PageLoading";
import { PhotoStrip } from "../components/PhotoViewer";
import { attemptsApi, dateTime, LETTERS, photosApi, points } from "../lms";
import { useDocumentTitle } from "../useDocumentTitle";
import { useHashTarget } from "../useHashTarget";
import { useLoad } from "../useLoad";
import RichText from "../components/RichText";
import Figures from "../components/Figures";
import PageProblem from "../components/PageProblem";

export default function ResultPage() {
  const { id } = useParams();
  const attemptId = Number(id);
  const [params] = useSearchParams();
  const { data, setData, error, loading, reload } = useLoad(() => attemptsApi.result(attemptId), [attemptId]);
  const headingRef = useRef<HTMLHeadingElement>(null);
  useDocumentTitle(data ? `Kết quả: ${data.title}` : "Kết quả");
  const loaded = data !== null;
  useEffect(() => headingRef.current?.focus(), [loaded]);
  useHashTarget(loaded);

  if (loading && !data) return <PageLoading />;
  if (error?.status === 409) return <Navigate to="/bai-tap" replace />; // giảng viên vừa mở lại bài, vào danh sách để làm tiếp
  if (error?.status === 404 || !data) return <PageProblem error={error} onRetry={() => void reload()} />;
  const full = data.questions.filter((q) => q.earned !== null && Number(q.earned) === Number(q.points)).length;
  // Bài chưa chấm xong thì chưa tính hạn, nhưng câu đã có điểm vẫn gửi phúc khảo được.
  const appealOpen = data.appeal_until === null ? data.pending > 0 : new Date(data.appeal_until) > new Date();

  return (
    <div className="page page-wide">
      <nav className="breadcrumb" aria-label="Vị trí">
        <Link to="/bai-tap">Bài được giao</Link>
        <span aria-hidden="true">/</span>
        <span aria-current="page">Kết quả</span>
      </nav>

      {params.get("het-gio") === "1" && (
        <div className="alert" role="status">
          Đã hết giờ. Bài được nộp tự động với những câu bạn đã lưu.
        </div>
      )}

      <div className="results-summary result-head">
        <ScoreSlip score10={data.score10 !== null ? Number(data.score10) : null} />
        <div>
          <h1 className="page-title" tabIndex={-1} ref={headingRef}>
            {data.title}
          </h1>
          <p className="page-intro">
            Nộp {data.submitted_at ? dateTime(data.submitted_at) : ""}
            {data.auto_submitted ? " (hệ thống tự thu)" : ""}.{" "}
            {!data.details_visible
              ? "Điểm và đáp án sẽ được công bố theo thiết lập của giảng viên."
              : data.pending > 0
                ? `Còn ${data.pending} câu tự luận đang chấm. Tổng điểm được công bố sau khi giảng viên duyệt.`
                : Number(data.total_points) === 10
                  ? `Đúng ${full}/${data.questions.length} câu.`
                  : `Đúng ${full}/${data.questions.length} câu, ${points(data.score ?? 0)}/${points(data.total_points)} điểm, quy đổi thang 10 là ${points(data.score10)}.`}
          </p>
          {data.appeal_until && full < data.questions.length && (
            <p className="page-intro">
              {appealOpen ? `Nếu thấy câu nào chấm chưa đúng, gửi phúc khảo trước ${dateTime(data.appeal_until)}.` : `Hạn gửi phúc khảo đã hết lúc ${dateTime(data.appeal_until)}.`}
            </p>
          )}
        </div>
      </div>

      <div className="result-layout">
      <div className="result-main">
      {data.details_visible && data.questions.length > 0 && (
        <ol className="review">
          {data.questions.map((question, index) => {
            const full = question.earned !== null && Number(question.earned) === Number(question.points);
            const zero = question.earned !== null && Number(question.earned) === 0;
            const tone = question.earned === null ? "is-pending" : full ? "is-correct" : zero ? "is-wrong" : "is-partial";
            return (
              <li key={question.id} id={`kq-${index + 1}`} className={`review-item ${tone}`}>
                <p className="review-question">
                  <span className="review-badge">
                    {question.earned === null ? "Đang chấm" : `${points(question.earned)}/${points(question.points)}`}
                  </span>
                  Câu {index + 1}. <RichText text={question.content} />
                </p>
                <Figures images={question.images} label={`câu ${index + 1}`} />
                {question.kind === "essay" ? (
                  <>
                    {(question.text || question.photos.length === 0) && <p className="essay-text">{question.text || "Bỏ trống."}</p>}
                    {question.photos.length > 0 && <PhotoStrip photos={question.photos} url={(photoId) => photosApi.url(data.attempt_id, photoId)} />}
                    {question.feedback && (
                      <p className="review-explanation">
                        <b>Nhận xét: </b>
                        {question.feedback}
                      </p>
                    )}
                  </>
                ) : (
                  <ol className="q-choices q-choices-review">
                    {(question.choices ?? []).map((choice, position) => {
                      const picked = question.choice_ids.includes(choice.id);
                      return (
                        <li key={choice.id} className={[choice.is_correct ? "is-correct" : "", picked && !choice.is_correct ? "is-wrong" : ""].join(" ")}>
                          <span className="q-letter">{LETTERS[position]}</span>
                          <span>
                            <RichText text={choice.content} />
                          </span>
                          {picked && (
                            <span className="picked-tag">
                              {choice.is_correct ? <Check className="ic ic-small" aria-hidden="true" /> : <X className="ic ic-small" aria-hidden="true" />}
                              Bạn chọn
                            </span>
                          )}
                        </li>
                      );
                    })}
                  </ol>
                )}
                {question.explanation && (
                  <p className="review-explanation">
                    <b>{question.kind === "essay" ? "Đáp án gợi ý: " : "Lời giải: "}</b>
                    <RichText text={question.explanation} />
                  </p>
                )}
                {question.earned !== null && (question.appeal || appealOpen) && (
                  <AppealRequest
                    attemptId={data.attempt_id}
                    questionId={question.id}
                    number={index + 1}
                    appeal={question.appeal}
                    full={full}
                    onChange={(appeal) =>
                      setData({ ...data, questions: data.questions.map((other) => (other.id === question.id ? { ...other, appeal } : other)) })
                    }
                  />
                )}
              </li>
            );
          })}
        </ol>
      )}
      </div>
      {data.details_visible && data.questions.length > 0 && (
        <aside className="result-aside panel">
          <h2 className="panel-title">Các câu</h2>
          <ol className="jump-grid">
            {data.questions.map((question, index) => {
              const tone = question.earned === null ? "pending" : Number(question.earned) === Number(question.points) ? "full" : Number(question.earned) > 0 ? "part" : "zero";
              return (
                <li key={question.id}>
                  <a href={`#kq-${index + 1}`} className={`jump jump-${tone}`} aria-label={`Câu ${index + 1}`}>
                    {index + 1}
                  </a>
                </li>
              );
            })}
          </ol>
        </aside>
      )}
      </div>
    </div>
  );
}
