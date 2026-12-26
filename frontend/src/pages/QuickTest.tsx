import { Radio, Trash2 } from "lucide-react";
import { useCallback, useEffect, useRef, useState } from "react";
import { Link, useNavigate, useParams } from "react-router-dom";

import { ApiError, errorText } from "../api";
import Confirm from "../components/Confirm";
import PageLoading from "../components/PageLoading";
import Editor from "../components/quick/Editor";
import Results from "../components/quick/Results";
import Room from "../components/quick/Room";
import { QUICK_STATE, quickApi, type QuickEntry, type QuickStats, type QuickTest } from "../quick";
import { useDocumentTitle } from "../useDocumentTitle";
import { useLiveRoom } from "../useLiveRoom";
import NotFoundPage from "./NotFound";

/** Phòng đang mở hoặc đã xong: nghe sự kiện trực tiếp và tự tải lại số liệu. */
function OpenedTest({ test, onChange }: { test: QuickTest; onChange: (test: QuickTest) => void }) {
  const [entries, setEntries] = useState<QuickEntry[] | null>(null);
  const [stats, setStats] = useState<QuickStats | null>(null);
  const [view, setView] = useState<"room" | "results">("room");
  const ended = test.state === "ended";
  const showResults = ended || view === "results";
  const timer = useRef(0);

  const load = useCallback(async () => {
    window.clearTimeout(timer.current);
    timer.current = 0;
    try {
      const [rows, numbers] = await Promise.all([quickApi.entries(test.id), showResults ? quickApi.stats(test.id) : null]);
      setEntries(rows);
      if (numbers) setStats(numbers);
    } catch {
      // Lần tải sau sẽ thử lại.
    }
  }, [test.id, showResults]);

  const reload = useCallback(async () => {
    try {
      onChange(await quickApi.get(test.id));
    } catch {
      // Lần tải sau sẽ thử lại.
    }
  }, [onChange, test.id]);

  useEffect(() => void load(), [load, test.state]);
  useEffect(() => {
    if (ended) return;
    // Phòng khi mất tín hiệu trực tiếp, và để nhận ra lúc bài tự kết thúc.
    const every = window.setInterval(() => {
      void load();
      void reload();
    }, 12000);
    return () => window.clearInterval(every);
  }, [ended, load, reload]);
  useEffect(() => () => window.clearTimeout(timer.current), []);

  const live = useLiveRoom(`quick-tests/${test.id}`, (message) => {
    if (message.type === "state") void reload();
    // Cả lớp trả lời cùng lúc sinh ra rất nhiều tin; gộp lại, mỗi giây tải nhiều nhất một lần.
    timer.current ||= window.setTimeout(() => void load(), 1000);
  });

  if (!entries || (showResults && !stats)) return <PageLoading inline />;
  return (
    <>
      {!ended && (
        <div className="quick-view">
          {test.state === "running" && (
            <div className="chip-row" role="group" aria-label="Chế độ xem">
              <button type="button" className="chip" aria-pressed={view === "room"} onClick={() => setView("room")}>
                Phòng thi
              </button>
              <button type="button" className="chip" aria-pressed={view === "results"} onClick={() => setView("results")}>
                Kết quả tới lúc này
              </button>
            </div>
          )}
          <span className={`live-dot live-${live}`} role="status">
            <Radio className="ic ic-small" aria-hidden="true" />
            {live === "live" ? "Trực tiếp" : live === "connecting" ? "Đang kết nối" : "Mất kết nối, đang thử lại"}
          </span>
        </div>
      )}
      {showResults && stats ? (
        <Results test={test} entries={entries} stats={stats} onChange={(next) => (onChange(next), void load())} onEntries={() => void load()} />
      ) : (
        <Room test={test} entries={entries} onChange={onChange} onEntries={() => void load()} />
      )}
    </>
  );
}

export default function QuickTestPage() {
  const { id } = useParams();
  const navigate = useNavigate();
  const [test, setTest] = useState<QuickTest | null>(null);
  const [error, setError] = useState<ApiError | null>(null);
  const [removing, setRemoving] = useState(false);
  const [round, setRound] = useState(0);
  const mounted = useRef(true);
  const current = useRef<string | undefined>(undefined);
  const isNew = id === "moi";

  useEffect(() => {
    mounted.current = true;
    return () => {
      mounted.current = false;
    };
  }, []);

  useEffect(() => {
    // Vừa lưu bản nháp đầu tiên thì địa chỉ đổi từ "moi" sang số thật, dữ liệu đã có sẵn.
    if (id === current.current) return;
    current.current = id;
    setError(null);
    setTest(null);
    setRound((value) => value + 1);
    if (id === "moi") return;
    quickApi
      .get(Number(id))
      .then((next) => mounted.current && current.current === id && setTest(next))
      .catch((caught) => setError(caught instanceof ApiError ? caught : new ApiError(0, "Không tải được bài.")));
  }, [id]);

  const saved = useCallback(
    (next: QuickTest) => {
      if (!mounted.current) return;
      if (current.current === "moi") {
        current.current = String(next.id);
        navigate(`/kiem-tra-nhanh/${next.id}`, { replace: true });
      }
      if (current.current === String(next.id)) setTest(next);
    },
    [navigate],
  );
  const change = useCallback((next: QuickTest) => setTest(next), []);

  useDocumentTitle(test?.title ?? "Bài kiểm tra mới");
  if (error?.status === 404 || (!isNew && !/^\d+$/.test(id ?? ""))) return <NotFoundPage />;
  if (error)
    return (
      <div className="page">
        <div className="alert alert-danger" role="alert">
          {errorText(error)}{" "}
          <button type="button" className="text-button" onClick={() => window.location.reload()}>
            Tải lại
          </button>
        </div>
      </div>
    );
  if (!test && !isNew) return <PageLoading />;

  const state = test?.state ?? "draft";
  return (
    <div className="page page-full quick-page">
      <nav className="breadcrumb" aria-label="Vị trí">
        <Link to="/kiem-tra-nhanh">Kiểm tra nhanh</Link>
        <span aria-hidden="true">/</span>
        <span aria-current="page">{test?.title ?? "Bài mới"}</span>
      </nav>
      {state === "draft" || !test ? (
        <>
          <h1 className="sr-only">Soạn bài kiểm tra</h1>
          <Editor key={round} test={test} onSaved={saved} onOpened={change} onRemove={test ? () => setRemoving(true) : undefined} />
        </>
      ) : (
        <>
          <header className="monitor-head">
            <div>
              <p className="monitor-sub">
                <span className={`status-pill status-${QUICK_STATE[state].tone}`}>{QUICK_STATE[state].label}</span>
                <span>
                  {test.question_count} câu, {test.duration_minutes} phút, {test.mode === "together" ? "làm cùng lúc" : "làm tự do"}
                </span>
              </p>
              <h1 className="page-title">{test.title}</h1>
            </div>
            {state === "ended" && (
              <button type="button" className="btn btn-quiet btn-small btn-quiet-danger" onClick={() => setRemoving(true)}>
                <Trash2 className="ic" aria-hidden="true" /> Xoá
              </button>
            )}
          </header>
          <OpenedTest key={test.id} test={test} onChange={change} />
        </>
      )}

      <Confirm
        open={removing}
        title="Xoá bài kiểm tra?"
        action="Xoá"
        busyLabel="Đang xoá"
        danger
        onConfirm={async () => {
          await quickApi.remove(test!.id);
          navigate("/kiem-tra-nhanh", { replace: true });
        }}
        onClose={() => setRemoving(false)}
      >
        <p>
          Đề{test && test.joined > 0 ? `, tên và bài làm của ${test.joined} học sinh` : ""} sẽ bị xoá hẳn, không lấy lại được.
        </p>
      </Confirm>
    </div>
  );
}
