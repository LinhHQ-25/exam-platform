import { useEffect, useMemo, useState } from "react";
import { useNavigate, useParams } from "react-router-dom";

import { ApiError } from "../api";
import ExamRunner, { type RunnerPort } from "../components/ExamRunner";
import PageLoading from "../components/PageLoading";
import { attemptsApi, photosApi, type Attempt } from "../lms";
import NotFoundPage from "./NotFound";

function Exam({ initial }: { initial: Attempt }) {
  const navigate = useNavigate();
  const { id, photo_limit: photoLimit } = initial;
  const [clock, setClock] = useState({ deadline_at: initial.deadline_at, server_time: initial.server_time });
  const port = useMemo<RunnerPort>(
    () => ({
      backupKey: `exam-attempt-${id}`,
      save: (questionId, draft) => attemptsApi.save(id, questionId, draft),
      submit: () => attemptsApi.submit(id),
      report: (kind, detail) => attemptsApi.event(id, kind, detail),
      photos: photoLimit
        ? {
            limit: photoLimit,
            url: (photoId) => photosApi.url(id, photoId),
            list: () => photosApi.list(id),
            add: (questionId, photoId, photo) => photosApi.add(id, questionId, photoId, photo),
            remove: (photoId) => photosApi.remove(id, photoId),
            link: (questionId) => photosApi.link(id, questionId),
          }
        : undefined,
      done: (automatic) => navigate(`/ket-qua/${id}${automatic ? "?het-gio=1" : ""}`, { replace: true }),
    }),
    [id, navigate, photoLimit],
  );
  useEffect(() => {
    // Giảng viên có thể cộng giờ, dời giờ đóng hoặc thu bài trong lúc đang làm. Hỏi lại cả khi quay về từ trang khác hay mở máy.
    let active = true;
    const ask = () =>
      attemptsApi
        .clock(id)
        .then((next) => {
          if (!active) return;
          if (next.submitted) port.done(false);
          else setClock({ deadline_at: next.deadline_at, server_time: next.server_time });
        })
        .catch(() => undefined);
    const timer = window.setInterval(ask, 20000 + Math.random() * 5000);
    const onVisible = () => {
      if (document.visibilityState === "visible") void ask();
    };
    document.addEventListener("visibilitychange", onVisible);
    return () => {
      active = false;
      window.clearInterval(timer);
      document.removeEventListener("visibilitychange", onVisible);
    };
  }, [id, port]);

  const longer = new Date(clock.deadline_at).getTime() - new Date(initial.deadline_at).getTime();
  const notice = longer >= 30000 ? `Bài của bạn được thêm ${Math.round(longer / 60000)} phút.` : "";
  const paper = useMemo(() => ({ ...initial, ...clock, group: initial.class_name }), [initial, clock]);
  return <ExamRunner paper={paper} port={port} notice={notice} />;
}

export default function TakeExamPage() {
  const { id } = useParams();
  const attemptId = Number(id);
  const navigate = useNavigate();
  const [attempt, setAttempt] = useState<Attempt | null>(null);
  const [error, setError] = useState<ApiError | null>(null);

  useEffect(() => {
    attemptsApi
      .get(attemptId)
      .then((data) => {
        if (data.submitted_at) navigate(`/ket-qua/${attemptId}`, { replace: true });
        else setAttempt(data);
      })
      .catch((caught) => setError(caught instanceof ApiError ? caught : new ApiError(0, "Không tải được bài.")));
  }, [attemptId, navigate]);

  if (error?.status === 404) return <NotFoundPage />;
  if (error)
    return (
      <div className="page">
        <div className="alert alert-danger" role="alert">
          {error.message}{" "}
          <button type="button" className="text-button" onClick={() => window.location.reload()}>
            Tải lại
          </button>
        </div>
      </div>
    );
  if (!attempt) return <PageLoading />;
  return <Exam initial={attempt} />;
}
