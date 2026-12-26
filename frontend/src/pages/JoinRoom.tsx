import { useCallback, useEffect, useMemo, useRef, useState, type FormEvent, type ReactNode } from "react";
import { useNavigate, useParams } from "react-router-dom";

import { ApiError, errorText } from "../api";
import { ScoreSlip } from "../components/Bubbles";
import Button from "../components/Button";
import ExamRunner, { type RunnerPort } from "../components/ExamRunner";
import { TextField } from "../components/Field";
import PetalBurst from "../components/home/PetalBurst";
import PageLoading from "../components/PageLoading";
import { AnswerSheet } from "../components/quick/EntryTable";
import Wordmark from "../components/Wordmark";
import { joinApi, type JoinInfo, type JoinStatus, type QuickPaper, type QuickResult } from "../quick";
import { normalize } from "../text";
import { useTimeLeft } from "../useClock";
import { useDocumentTitle } from "../useDocumentTitle";
import CodeInput from "../components/CodeInput";

const CODE_LENGTH = 6;
const tidy = (value: string) => value.toUpperCase().replace(/[^A-Z0-9]/g, "").slice(0, CODE_LENGTH);

function Frame({ children, wide = false }: { children: ReactNode; wide?: boolean }) {
  return (
    <div className="join">
      <header className="join-top">
        <Wordmark light />
      </header>
      <main className={wide ? "join-card is-wide" : "join-card"} id="noi-dung">
        {children}
      </main>
    </div>
  );
}

function CodeForm({ problem }: { problem?: string }) {
  useDocumentTitle("Vào thi bằng mã");
  const navigate = useNavigate();
  const [code, setCode] = useState("");
  const [error, setError] = useState("");
  const [typed, setTyped] = useState(false); // gõ mã mới thì lời báo của mã cũ không còn đúng

  function submit(event: FormEvent) {
    event.preventDefault();
    if (code.length !== CODE_LENGTH) return setError("Mã phòng có sáu ký tự.");
    navigate(`/vao-thi/${code}`);
  }

  const shown = error || (typed ? undefined : problem);
  return (
    <Frame>
      <form onSubmit={submit} noValidate>
        <h1>Nhập mã phòng</h1>
        <p>Mã gồm sáu ký tự do người dạy gửi hoặc chiếu trên màn hình.</p>
        <CodeInput
          label="Mã phòng"
          hideLabel
          length={CODE_LENGTH}
          value={code}
          error={shown}
          onChange={(next) => {
            setError("");
            setTyped(true);
            setCode(next);
          }}
        />
        <Button type="submit" block className="btn-large">
          Vào phòng
        </Button>
      </form>
    </Frame>
  );
}

function NameForm({ info, onEnter }: { info: JoinInfo; onEnter: (status: JoinStatus) => void }) {
  const [name, setName] = useState("");
  const [query, setQuery] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const listed = info.roster.length > 0;
  const names = info.roster.filter((item) => normalize(item.name).includes(normalize(query)));

  async function enter(chosen: string) {
    if (chosen.trim().length < 2) return setError("Nhập họ và tên của bạn.");
    setBusy(true);
    setError("");
    try {
      onEnter(await joinApi.enter(info.code, chosen.trim()));
    } catch (caught) {
      setError(caught instanceof ApiError ? (caught.fields.name ?? caught.message) : errorText(caught));
      setBusy(false);
    }
  }

  const about = (
    <p>
      {info.host} mời bạn làm bài: {info.question_count} câu trong {info.duration_minutes} phút.
      {info.mode === "anytime" && " Vào phòng rồi bấm Bắt đầu thì đồng hồ mới chạy."}
    </p>
  );

  if (listed)
    return (
      <Frame>
        <h1>{info.title}</h1>
        {about}
        <div className="pick-name">
          {info.roster.length > 12 && (
            <input type="search" className="input" placeholder="Tìm tên của bạn" aria-label="Tìm tên của bạn" value={query} onChange={(event) => setQuery(event.target.value)} />
          )}
          <ul>
            {names.map((item) => (
              <li key={item.name}>
                <button type="button" disabled={busy || item.taken} aria-pressed={name === item.name} onClick={() => setName(item.name)}>
                  {item.name}
                  {item.taken && <small>đã vào</small>}
                </button>
              </li>
            ))}
            {names.length === 0 && <li className="muted">Không có tên này trong danh sách.</li>}
          </ul>
        </div>
        {error && (
          <p className="field-error" role="alert">
            {error}
          </p>
        )}
        <Button type="button" block className="btn-large" loading={busy} disabled={!name} onClick={() => void enter(name)}>
          {name ? `Tôi là ${name}` : "Chọn tên của bạn"}
        </Button>
      </Frame>
    );

  return (
    <Frame>
      <form
        onSubmit={(event) => {
          event.preventDefault();
          void enter(name);
        }}
        noValidate
      >
        <h1>{info.title}</h1>
        {about}
        <TextField label="Họ và tên" autoComplete="name" autoFocus maxLength={80} value={name} error={error} onChange={(event) => setName(event.target.value)} />
        <Button type="submit" block className="btn-large" loading={busy}>
          Vào phòng
        </Button>
      </form>
    </Frame>
  );
}

function Waiting({ status }: { status: JoinStatus }) {
  const left = useTimeLeft(status.state === "running" ? status.starts_at : null, status.server_time);
  const counting = left !== null && left > 0;
  return (
    <Frame>
      <div className="join-wait" role="status">
        {counting ? (
          <p key={Math.ceil(left / 1000)} className="join-count">
            {Math.ceil(left / 1000)}
          </p>
        ) : (
          <span className="join-dots" aria-hidden="true">
            <i />
            <i />
            <i />
            <i />
          </span>
        )}
        <h1>{counting ? "Chuẩn bị bắt đầu" : `Chào ${status.name}`}</h1>
        <p>{counting ? "Cả phòng cùng bắt đầu, câu trả lời tự lưu." : `Bạn đã vào phòng. Bài mở khi ${status.host} bấm bắt đầu, cứ để trang này mở.`}</p>
        {!counting && <p className="join-people">{status.joined} người trong phòng</p>}
      </div>
    </Frame>
  );
}

function Finished({ result, code, late, onReopened }: { result: QuickResult; code: string; late: boolean; onReopened: () => void }) {
  useDocumentTitle(`Kết quả: ${result.title}`);
  const [current, setCurrent] = useState(result);
  const waiting = !current.ended && !current.details_visible;
  const reopened = useRef(onReopened);
  reopened.current = onReopened;

  useEffect(() => {
    if (!waiting) return;
    // Đáp án mở ra khi người dạy kết thúc bài; hỏi lại thưa thôi vì học sinh có thể đã rời đi.
    const timer = window.setInterval(() => {
      if (document.visibilityState !== "visible") return;
      joinApi
        .result(code)
        .then(setCurrent)
        // 409: người dạy vừa cho làm tiếp bài lỡ nộp.
        .catch((caught) => caught instanceof ApiError && caught.status === 409 && reopened.current());
    }, 10000);
    return () => window.clearInterval(timer);
  }, [code, waiting]);

  const score = current.score === null ? null : Number(current.score);
  return (
    <Frame wide={current.questions.length > 0}>
      <div className="join-result">
        {score !== null && score >= 8 && <PetalBurst />}
        <p className="join-name">{current.name}</p>
        <h1>{current.title}</h1>
        {score !== null ? <ScoreSlip score10={score} /> : <p className="join-sent">Đã nộp bài. Điểm hiện ở đây khi người dạy kết thúc bài.</p>}
        {current.correct !== null && (
          <p>
            Đúng {current.correct}/{current.total} câu.{current.auto_submitted || late ? " Máy tự thu những câu đã lưu." : ""}
          </p>
        )}
        {waiting && score !== null && <p className="muted">Đáp án mở ra khi người dạy kết thúc bài. Cứ để trang này mở hoặc quay lại sau bằng đúng đường dẫn này.</p>}
      </div>
      {current.questions.length > 0 && <AnswerSheet result={current} own />}
    </Frame>
  );
}

function Working({ code, paper, deadline, serverTime, onDone }: { code: string; paper: QuickPaper; deadline: string; serverTime: string; onDone: (late: boolean) => void }) {
  const done = useRef(onDone);
  done.current = onDone;
  const [leaves, setLeaves] = useState(0);
  const port = useMemo<RunnerPort>(
    () => ({
      backupKey: `quick-${code}`,
      save: (questionId, draft) => joinApi.save(code, questionId, draft),
      submit: () => joinApi.submit(code),
      report: () => Promise.resolve(),
      done: (late) => done.current(late),
    }),
    [code],
  );

  useEffect(() => {
    // Tải lại trang cũng làm trang bị ẩn, nhưng không phải là chuyển sang chỗ khác.
    let reloading = false;
    const onUnload = () => {
      reloading = true;
    };
    function onVisibility() {
      if (reloading) return;
      if (document.visibilityState === "hidden") void joinApi.leave(code).catch(() => undefined);
      else setLeaves((count) => count + 1);
    }
    window.addEventListener("beforeunload", onUnload);
    document.addEventListener("visibilitychange", onVisibility);
    return () => {
      window.removeEventListener("beforeunload", onUnload);
      document.removeEventListener("visibilitychange", onVisibility);
    };
  }, [code]);

  const shaped = useMemo(
    () => ({
      title: paper.title,
      group: `${paper.name}, bài của ${paper.host}`,
      deadline_at: deadline,
      server_time: serverTime,
      proctoring: false,
      open_book: true,
      questions: paper.questions.map((question) => ({
        id: question.id,
        kind: question.kind,
        content: question.text,
        images: question.images,
        choices: question.options.map((option) => ({ id: option.id, content: option.text })),
      })),
      answers: paper.answers,
    }),
    [paper, deadline, serverTime],
  );

  return <ExamRunner paper={shaped} port={port} notice={leaves ? `Bạn đã rời khỏi trang làm bài ${leaves} lần. Người dạy thấy con số này.` : ""} />;
}

type Step =
  | { at: "loading" }
  | { at: "code"; problem?: string }
  | { at: "name"; info: JoinInfo }
  | { at: "ready"; status: JoinStatus }
  | { at: "waiting"; status: JoinStatus }
  | { at: "working"; paper: QuickPaper; deadline: string; serverTime: string }
  | { at: "finished"; result: QuickResult; late: boolean };

function RoomVisit({ code }: { code: string }) {
  const [step, setStep] = useState<Step>({ at: "loading" });
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  useDocumentTitle(step.at === "name" ? step.info.title : "Phòng kiểm tra");

  const finish = useCallback(
    async (late: boolean) => {
      const result = await joinApi.result(code);
      setStep({ at: "finished", result, late });
    },
    [code],
  );

  const retry = useRef(0);
  useEffect(() => () => window.clearTimeout(retry.current), []);
  const work = useCallback(async (): Promise<void> => {
    try {
      const paper = await joinApi.paper(code);
      setStep({ at: "working", paper, deadline: paper.deadline_at, serverTime: paper.server_time });
    } catch (caught) {
      if (caught instanceof ApiError && caught.status === 409) {
        const status = await joinApi.me(code).catch(() => null);
        if (status?.status === "submitted") await finish(false);
        else if (status?.state === "running") retry.current = window.setTimeout(() => void work(), 600);
        else setError("Bài đã kết thúc trước khi bạn bắt đầu.");
      } else setError(errorText(caught));
    }
  }, [code, finish]);

  /** Đi tới đúng bước theo trạng thái máy chủ, nên tải lại trang không mất chỗ. */
  const follow = useCallback(
    async (status: JoinStatus) => {
      if (status.status === "submitted") return finish(false);
      if (status.state === "ended") return setError("Bài kiểm tra này đã kết thúc.");
      const started = status.starts_at !== null && new Date(status.starts_at) <= new Date(status.server_time);
      if (status.mode === "anytime") return status.deadline_at ? work() : setStep({ at: "ready", status });
      if (status.state === "running" && started) return work();
      setStep({ at: "waiting", status });
    },
    [finish, work],
  );

  useEffect(() => {
    let active = true;
    joinApi
      .info(code)
      .then(async (info) => {
        if (!active) return;
        if (info.me) await follow(await joinApi.me(code));
        else if (info.state === "ended") setStep({ at: "code", problem: "Bài kiểm tra này đã kết thúc." });
        else setStep({ at: "name", info });
      })
      .catch((caught) => active && setStep({ at: "code", problem: errorText(caught) }));
    return () => {
      active = false;
    };
  }, [code, follow]);

  const at = step.at;
  useEffect(() => {
    if (at !== "waiting" && at !== "working") return;
    let timer = 0;
    let active = true;
    const ask = async () => {
      try {
        const status = await joinApi.me(code);
        if (!active) return;
        if (at === "waiting") await follow(status);
        else if (status.status === "submitted" || status.state === "ended") await finish(false);
        else if (status.deadline_at) setStep((now) => (now.at === "working" ? { ...now, deadline: status.deadline_at!, serverTime: status.server_time } : now));
      } catch (caught) {
        if (active && caught instanceof ApiError && caught.status === 404) setStep({ at: "code", problem: "Bạn không còn ở trong phòng này. Nhập lại mã để vào." });
      }
      if (active) timer = window.setTimeout(ask, at === "waiting" ? 2000 : 8000);
    };
    timer = window.setTimeout(ask, at === "waiting" ? 1500 : 8000);
    return () => {
      active = false;
      window.clearTimeout(timer);
    };
  }, [at, code, finish, follow]);

  // Đếm ngược chạm 0 thì mở đề ngay, không đợi lượt hỏi kế tiếp.
  const starts = step.at === "waiting" && step.status.state === "running" ? step.status : null;
  useEffect(() => {
    if (!starts?.starts_at) return;
    const wait = new Date(starts.starts_at).getTime() - new Date(starts.server_time).getTime();
    const timer = window.setTimeout(() => void work(), Math.max(0, wait) + 150);
    return () => window.clearTimeout(timer);
  }, [starts, work]);

  if (error)
    return (
      <Frame>
        <h1>Chưa vào được bài</h1>
        <p role="alert">{error}</p>
        <Button type="button" block className="btn-large" onClick={() => window.location.reload()}>
          Thử lại
        </Button>
      </Frame>
    );
  switch (step.at) {
    case "loading":
      return <PageLoading />;
    case "code":
      return <CodeForm problem={step.problem} />;
    case "name":
      return <NameForm info={step.info} onEnter={(status) => void follow(status)} />;
    case "ready":
      return (
        <Frame>
          <h1>Chào {step.status.name}</h1>
          <p>
            {step.status.title}. Bấm Bắt đầu là đồng hồ chạy, tải lại trang cũng không được thêm giờ. Câu trả lời tự lưu.
          </p>
          <Button
            type="button"
            block
            className="btn-large"
            loading={busy}
            onClick={async () => {
              setBusy(true);
              await work();
              setBusy(false);
            }}
          >
            Bắt đầu làm bài
          </Button>
        </Frame>
      );
    case "waiting":
      return <Waiting status={step.status} />;
    case "working":
      return <Working code={code} paper={step.paper} deadline={step.deadline} serverTime={step.serverTime} onDone={(late) => void finish(late)} />;
    case "finished":
      return <Finished result={step.result} code={code} late={step.late} onReopened={() => void joinApi.me(code).then(follow).catch(() => undefined)} />;
  }
}

/** Học sinh vào phòng kiểm tra nhanh bằng mã và tên, không cần tài khoản. */
export default function JoinRoomPage() {
  const { code } = useParams();
  const clean = tidy(code ?? "");
  return clean.length === CODE_LENGTH ? <RoomVisit key={clean} code={clean} /> : <CodeForm problem={code ? "Mã phòng có sáu ký tự." : undefined} />;
}
