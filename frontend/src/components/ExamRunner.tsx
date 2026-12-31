import { Bookmark, Camera, CloudOff, Loader2, Check } from "lucide-react";
import { useCallback, useEffect, useRef, useState } from "react";

import { ApiError } from "../api";
import { LETTERS, points, type AnswerPhoto, type ReportedEvent } from "../lms";
import { ObjectWatcher, type ObjectState } from "../objects";
import type { ObjectAlarm } from "../objectRules";
import { FaceWatcher, keepPlaying, openCamera, type FaceState } from "../proctor";
import { useDocumentTitle } from "../useDocumentTitle";
import Button from "./Button";
import Modal from "./Modal";
import PhotoAnswer, { type PhoneLink } from "./PhotoAnswer";
import Wordmark from "./Wordmark";
import Figures from "./Figures";
import RichText from "./RichText";
import { useServerClock } from "../useClock";
import { useMediaQuery } from "../useMediaQuery";
import { usePhotoPages, type PhotoTarget } from "../usePhotoPages";

export interface Draft {
  choice_ids: number[];
  text: string;
}

export interface RunnerQuestion {
  id: number;
  kind: "single" | "multiple" | "essay" | "short";
  content: string;
  images: string[];
  /** Bỏ trống khi mọi câu bằng điểm nhau. */
  points?: string | number;
  choices: { id: number; content: string }[];
}

export interface RunnerPaper {
  title: string;
  /** Dòng nhỏ phía trên tên bài: lớp học phần hoặc người tổ chức. */
  group: string;
  deadline_at: string;
  server_time: string;
  proctoring: boolean;
  open_book: boolean;
  questions: RunnerQuestion[];
  answers: { question_id: number; choice_ids: number[]; text: string }[];
  photos?: AnswerPhoto[];
}

/** Cách bài làm nói chuyện với máy chủ. Bài của lớp học phần và bài kiểm tra nhanh dùng chung một màn hình làm bài. */
export interface RunnerPort {
  /** Khoá giữ bản sao lưu trên máy khi mất mạng. */
  backupKey: string;
  save: (questionId: number, draft: Draft) => Promise<unknown>;
  submit: () => Promise<unknown>;
  report: (kind: ReportedEvent, detail: string) => Promise<unknown>;
  /** Có khi bài cho nộp ảnh chụp bài viết tay. */
  photos?: PhotoTarget & { link: (questionId: number) => Promise<PhoneLink> };
  /** Bài đã nộp xong, hoặc máy chủ báo bài đã đóng. */
  done: (automatic: boolean) => void;
}

const CAMERA_AWAY = 90; // giây; rời trang lâu hơn mức này thì không còn là chụp một trang giấy
const PHONE_OPEN = 5 * 60 * 1000; // bài có giám sát: hộp chụp bằng điện thoại tự đóng sau chừng này

type SaveState = "idle" | "saving" | "saved" | "offline";

function clock(ms: number): string {
  const total = Math.max(0, Math.floor(ms / 1000));
  const hours = Math.floor(total / 3600);
  const minutes = Math.floor((total % 3600) / 60);
  const seconds = total % 60;
  const mm = String(minutes).padStart(2, "0");
  const ss = String(seconds).padStart(2, "0");
  return hours ? `${hours}:${mm}:${ss}` : `${mm}:${ss}`;
}

const FACE_LABEL: Record<FaceState, string> = {
  loading: "Đang khởi động nhận diện",
  ok: "Đã thấy khuôn mặt",
  none: "Không thấy khuôn mặt",
  many: "Thấy nhiều khuôn mặt",
  unavailable: "Chỉ ghi nhận rời trang",
};

const OBJECT_ALARM: Record<ObjectAlarm, { detail: string; warning: string }> = {
  phone: { detail: "Camera thấy điện thoại", warning: "Camera nhận thấy điện thoại. Sự kiện đã được ghi nhận, hãy cất điện thoại để tiếp tục." },
  book: { detail: "Camera thấy sách vở", warning: "Camera nhận thấy sách vở. Bài này không cho dùng tài liệu, sự kiện đã được ghi nhận." },
  multi_face: { detail: "Camera thấy từ hai người", warning: "Camera nhận thấy có người khác trong khung hình. Sự kiện đã được ghi nhận." },
};

function ProctorPanel({
  openBook,
  paused,
  report,
  warn,
}: {
  openBook: boolean;
  /** Đang chụp bài bằng điện thoại: máy ảnh vẫn chạy nhưng không cảnh báo, vì lúc này cầm điện thoại là được phép. */
  paused: boolean;
  report: (kind: ReportedEvent, detail?: string) => void;
  warn: (text: string) => void;
}) {
  const quiet = useRef(paused);
  quiet.current = paused;
  const videoRef = useRef<HTMLVideoElement>(null);
  const [face, setFace] = useState<FaceState>("loading");
  const [camera, setCamera] = useState<"on" | "off">("on");
  const [objects, setObjects] = useState<ObjectState>("loading");

  useEffect(() => {
    let stream: MediaStream | null = null;
    let watcher: FaceWatcher | null = null;
    let objects: ObjectWatcher | null = null;
    let cancelled = false;
    openCamera()
      .then((opened) => {
        if (cancelled) return opened.getTracks().forEach((track) => track.stop());
        stream = opened;
        const video = videoRef.current!;
        video.srcObject = opened;
        keepPlaying(video);
        opened.getVideoTracks()[0]?.addEventListener("ended", () => {
          setCamera("off");
          report("camera_off", "Camera ngừng hoạt động");
        });
        watcher = new FaceWatcher(video, setFace, (kind, detail) => {
          if (!quiet.current) report(kind, detail);
        });
        void watcher.start();
        objects = new ObjectWatcher(video, {
          openBook,
          onState: setObjects, // Không có mô hình thì vẫn còn nhận diện khuôn mặt và ghi nhận rời trang.
          onAlarm: (kind) => {
            if (quiet.current) return;
            report(kind, OBJECT_ALARM[kind].detail);
            warn(OBJECT_ALARM[kind].warning);
          },
        });
        void objects.start();
      })
      .catch(() => {
        setCamera("off");
        setFace("unavailable");
        report("camera_off", "Không mở được camera");
      });
    return () => {
      cancelled = true;
      watcher?.stop();
      objects?.stop();
      stream?.getTracks().forEach((track) => track.stop());
    };
  }, [openBook, report, warn]);

  return (
    <div className={`proctor proctor-${camera === "off" ? "off" : face}`}>
      <video ref={videoRef} playsInline muted aria-label="Camera giám sát" />
      {camera === "off" && (
        <span className="proctor-off">
          <Camera className="ic" aria-hidden="true" />
        </span>
      )}
      <span className="proctor-state" role="status">
        {camera === "off" ? "Camera đang tắt" : paused ? "Đang chụp bài" : face === "unavailable" && objects === "on" ? "Đang giám sát" : FACE_LABEL[face]}
      </span>
    </div>
  );
}

export default function ExamRunner({
  paper: initial,
  port,
  notice = "",
}: {
  paper: RunnerPaper;
  port: RunnerPort;
  /** Lời nhắc từ trang bọc ngoài, hiện như một cảnh báo. */
  notice?: string;
}) {
  const { backupKey } = port;
  // Đồng hồ đi theo giờ máy chủ cộng thời gian đã trôi qua, nên chỉnh giờ trên máy giữa chừng không ảnh hưởng.
  const serverNow = useServerClock(initial.server_time);
  const deadline = new Date(initial.deadline_at).getTime();
  const questions = initial.questions;

  const [drafts, setDrafts] = useState<Record<number, Draft>>(() => {
    const map: Record<number, Draft> = {};
    for (const answer of initial.answers) map[answer.question_id] = { choice_ids: answer.choice_ids, text: answer.text };
    try {
      const saved = JSON.parse(localStorage.getItem(backupKey) ?? "{}") as Record<number, Draft>;
      Object.assign(map, saved);
    } catch {
      // Không có bản sao lưu.
    }
    return map;
  });
  const [index, setIndex] = useState(0);
  const [flags, setFlags] = useState<Set<number>>(new Set());
  const [left, setLeft] = useState(() => deadline - serverNow());
  const [saveState, setSaveState] = useState<SaveState>("idle");
  const [savedAt, setSavedAt] = useState<Date | null>(null);
  const [confirming, setConfirming] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [fatal, setFatal] = useState("");
  const [warning, setWarning] = useState("");
  useEffect(() => setWarning(notice), [notice]);
  const pending = useRef<Map<number, Draft>>(new Map());
  const flushing = useRef(false);
  const essayTimer = useRef(0);
  const finished = useRef(false);
  const headingRef = useRef<HTMLHeadingElement>(null);
  const pages = usePhotoPages(port.photos, initial.photos ?? []);
  const latestPages = useRef(pages);
  latestPages.current = pages;
  const [phoneOpen, setPhoneOpen] = useState(false);
  const narrow = useMediaQuery("(max-width: 1024px)");
  const phoneSince = useRef(0);
  const cameraOpen = useRef(false);

  useDocumentTitle(`${clock(left)} còn lại, ${initial.title}`);

  const writeBackup = useCallback(() => {
    try {
      const data = Object.fromEntries(pending.current.entries());
      if (pending.current.size) localStorage.setItem(backupKey, JSON.stringify(data));
      else localStorage.removeItem(backupKey);
    } catch {
      // Trình duyệt chặn lưu trữ.
    }
  }, [backupKey]);

  const flush = useCallback(async () => {
    if (flushing.current || pending.current.size === 0) return;
    flushing.current = true;
    setSaveState("saving");
    try {
      while (pending.current.size) {
        const [questionId, draft] = pending.current.entries().next().value as [number, Draft];
        try {
          await port.save(questionId, draft);
          if (pending.current.get(questionId) === draft) pending.current.delete(questionId);
          writeBackup();
        } catch (caught) {
          if (caught instanceof ApiError && caught.status === 409) {
            pending.current.clear();
            writeBackup();
            finished.current = true;
            port.done(false);
            return;
          }
          if (caught instanceof ApiError && caught.status === 422) {
            pending.current.delete(questionId);
            continue;
          }
          setSaveState("offline");
          return;
        }
      }
      setSaveState("saved");
      setSavedAt(new Date());
    } finally {
      flushing.current = false;
    }
  }, [port, writeBackup]);

  useEffect(() => {
    if (pending.current.size === 0 && Object.keys(drafts).length) {
      // Gửi lại các câu chỉ còn trong bản sao lưu trên máy (lần trước mất mạng).
      try {
        const saved = JSON.parse(localStorage.getItem(backupKey) ?? "{}") as Record<string, Draft>;
        for (const [key, value] of Object.entries(saved)) pending.current.set(Number(key), value);
        void flush();
      } catch {
        // Bỏ qua.
      }
    }
    const retry = window.setInterval(() => void flush(), 5000);
    return () => window.clearInterval(retry);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const submit = useCallback(
    async (automatic: boolean) => {
      if (finished.current) return;
      setSubmitting(true);
      window.clearTimeout(essayTimer.current);
      await flush();
      await latestPages.current?.settle(15000); // ảnh đang gửi dở thì chờ gửi nốt
      // Hết giờ thì cả phòng nộp cùng một lúc. Câu trả lời đã nằm trên máy chủ, nên giãn lệnh nộp ra vài giây cho máy chủ đỡ dồn.
      if (automatic) await new Promise((resolve) => window.setTimeout(resolve, Math.random() * 5000));
      try {
        await port.submit();
        finished.current = true;
        try {
          localStorage.removeItem(backupKey);
        } catch {
          // Bỏ qua.
        }
        if (document.fullscreenElement) await document.exitFullscreen().catch(() => undefined);
        port.done(automatic);
      } catch (caught) {
        setSubmitting(false);
        setFatal(caught instanceof ApiError ? caught.message : "Chưa nộp được do mất kết nối. Bài làm vẫn được lưu trên thiết bị, vui lòng nộp lại.");
      }
    },
    [backupKey, flush, port],
  );

  useEffect(() => {
    const timer = window.setInterval(() => {
      const remaining = deadline - serverNow();
      setLeft(remaining);
      if (remaining <= 0 && !finished.current) {
        window.clearInterval(timer);
        void submit(true);
      }
    }, 500);
    return () => window.clearInterval(timer);
  }, [deadline, serverNow, submit]);

  useEffect(() => {
    function warn(event: BeforeUnloadEvent) {
      if (!finished.current && pending.current.size) event.preventDefault();
    }
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, []);

  const report = useCallback(
    (kind: ReportedEvent, detail = "") => {
      if (finished.current) return;
      void port.report(kind, detail).catch(() => undefined);
    },
    [port],
  );

  useEffect(() => {
    if (!initial.proctoring) return;
    let hiddenAt = 0;
    function onVisibility() {
      if (document.visibilityState === "hidden") hiddenAt = Date.now();
      else if (hiddenAt) {
        const seconds = Math.round((Date.now() - hiddenAt) / 1000);
        hiddenAt = 0;
        // Làm bài trên điện thoại thì mở máy ảnh cũng làm trang bị che; đó không phải là rời trang.
        if (cameraOpen.current && seconds <= CAMERA_AWAY) return report("photo", `Mở máy ảnh ${seconds} giây`);
        report("tab_hidden", `Rời trang ${seconds} giây`);
        setWarning("Bạn vừa rời khỏi trang làm bài. Sự kiện này đã được ghi nhận và gửi tới giảng viên.");
      }
    }
    function onFullscreen() {
      if (!document.fullscreenElement && !finished.current) {
        // Vài trình duyệt tự thoát toàn màn hình khi mở hộp chọn tệp.
        if (cameraOpen.current) return setWarning("Trình duyệt vừa thoát toàn màn hình để chọn ảnh. Bấm Vào lại toàn màn hình để tiếp tục.");
        report("fullscreen_exit");
        setWarning("Bạn đã thoát chế độ toàn màn hình. Bấm Vào lại toàn màn hình để tiếp tục.");
      }
    }
    document.addEventListener("visibilitychange", onVisibility);
    document.addEventListener("fullscreenchange", onFullscreen);
    return () => {
      document.removeEventListener("visibilitychange", onVisibility);
      document.removeEventListener("fullscreenchange", onFullscreen);
    };
  }, [initial.proctoring, report]);

  /** Máy ảnh hoặc hộp chọn tệp sắp che trang. Cờ này tắt sau khi người dùng quay lại, kể cả khi bấm huỷ. */
  const openingCamera = useCallback(() => {
    cameraOpen.current = true;
    window.addEventListener("focus", () => window.setTimeout(() => (cameraOpen.current = false), 1500), { once: true });
  }, []);

  const usingPhone = useCallback(
    (open: boolean) => {
      setPhoneOpen(open);
      if (open) phoneSince.current = Date.now();
      else if (initial.proctoring && phoneSince.current) {
        report("photo", `Chụp bằng điện thoại, mở ${Math.round((Date.now() - phoneSince.current) / 1000)} giây`);
        phoneSince.current = 0;
      }
    },
    [initial.proctoring, report],
  );

  function update(questionId: number, draft: Draft, immediate: boolean) {
    setDrafts((current) => ({ ...current, [questionId]: draft }));
    pending.current.set(questionId, draft);
    writeBackup();
    setSaveState("saving");
    window.clearTimeout(essayTimer.current);
    if (immediate) void flush();
    else essayTimer.current = window.setTimeout(() => void flush(), 1200);
  }

  const question = questions[index];
  const draft = drafts[question.id] ?? { choice_ids: [], text: "" };
  const answered = (qid: number) => {
    const value = drafts[qid];
    return Boolean(value && (value.choice_ids.length || value.text.trim())) || Boolean(pages?.count(qid));
  };
  const unanswered = questions.filter((item) => !answered(item.id)).length;
  const urgent = left <= 5 * 60 * 1000;

  function review() {
    void pages?.refresh();
    setConfirming(true);
  }

  function choose(choiceId: number) {
    if (question.kind === "single") update(question.id, { choice_ids: draft.choice_ids[0] === choiceId ? [] : [choiceId], text: "" }, true);
    else {
      const next = draft.choice_ids.includes(choiceId) ? draft.choice_ids.filter((id) => id !== choiceId) : [...draft.choice_ids, choiceId];
      update(question.id, { choice_ids: next, text: "" }, true);
    }
  }

  function goTo(next: number) {
    setIndex(next);
    if (questions[next].kind === "essay") void pages?.refresh(); // ảnh gửi từ điện thoại sau khi hộp mã QR đã đóng
    requestAnimationFrame(() => headingRef.current?.focus());
  }

  useEffect(() => {
    function onKey(event: KeyboardEvent) {
      if (event.target instanceof HTMLTextAreaElement || event.target instanceof HTMLInputElement || event.ctrlKey || event.metaKey || event.altKey) return;
      if (question.kind === "essay" || question.kind === "short" || document.querySelector("dialog[open]")) return;
      const position = event.key.length === 1 ? LETTERS.indexOf(event.key.toUpperCase()) : -1;
      if (position >= 0 && position < question.choices.length) choose(question.choices[position].id);
    }
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  });

  // Màn hình hẹp: khung camera nằm trong thanh trên cùng, để không che câu hỏi và nút bấm.
  const proctor = initial.proctoring && (
    <ProctorPanel openBook={initial.open_book || pages !== null} paused={phoneOpen} report={report} warn={setWarning} />
  );

  return (
    <div className="exam">
      <header className="exam-top">
        <div className="exam-top-inner">
          <Wordmark />
          <div className="exam-title">
            <span>{initial.group}</span>
            <strong>{initial.title}</strong>
          </div>
          <span className={`save-state save-${saveState}`} role="status" aria-live="polite">
            {saveState === "saving" ? (
              <>
                <Loader2 className="ic ic-small spin" aria-hidden="true" /> Đang lưu
              </>
            ) : saveState === "offline" ? (
              <>
                <CloudOff className="ic ic-small" aria-hidden="true" /> Mất kết nối, bài vẫn giữ trên máy
              </>
            ) : savedAt ? (
              <>
                <Check className="ic ic-small" aria-hidden="true" /> Đã lưu {savedAt.toLocaleTimeString("vi-VN", { hour: "2-digit", minute: "2-digit" })}
              </>
            ) : (
              "Câu trả lời tự lưu"
            )}
          </span>
          {narrow && proctor}
          <span className={urgent ? "countdown countdown-urgent" : "countdown"} role="timer" aria-label={`Còn ${clock(left)}`}>
            <span className="countdown-dot" aria-hidden="true" />
            {clock(left)}
          </span>
          <Button type="button" className="btn-small" loading={submitting} onClick={review}>
            Nộp bài
          </Button>
        </div>
      </header>

      {warning && (
        <div className="exam-warning" role="alert">
          <span>{warning}</span>
          {initial.proctoring && !document.fullscreenElement && document.fullscreenEnabled && (
            <button
              type="button"
              className="btn btn-secondary btn-small"
              onClick={() => void document.documentElement.requestFullscreen().catch(() => undefined).then(() => setWarning(""))}
            >
              Vào lại toàn màn hình
            </button>
          )}
          <button type="button" className="text-button" onClick={() => setWarning("")}>
            Đã hiểu
          </button>
        </div>
      )}
      {fatal && (
        <div className="exam-warning exam-warning-danger" role="alert">
          <span>{fatal}</span>
          <button type="button" className="btn btn-primary btn-small" onClick={() => void submit(false)}>
            Nộp lại
          </button>
        </div>
      )}

      <main className="exam-main" id="noi-dung">
        <section className="question-sheet" aria-labelledby="question-text">
          <div className="question-count">
            Câu {index + 1} / {questions.length}
            {question.points !== undefined && <span className="question-points">{points(question.points)} điểm</span>}
            {question.kind === "multiple" && <span className="question-multi">Chọn tất cả đáp án đúng</span>}
            <button
              type="button"
              className={flags.has(question.id) ? "flag-button is-on" : "flag-button"}
              aria-pressed={flags.has(question.id)}
              onClick={() =>
                setFlags((current) => {
                  const next = new Set(current);
                  if (next.has(question.id)) next.delete(question.id);
                  else next.add(question.id);
                  return next;
                })
              }
            >
              <Bookmark className="ic ic-small" aria-hidden="true" /> {flags.has(question.id) ? "Đã đánh dấu" : "Đánh dấu xem lại"}
            </button>
          </div>
          <h1 id="question-text" className="question-text" tabIndex={-1} ref={headingRef}>
            <RichText text={question.content} />
          </h1>
          <Figures images={question.images} label={`câu ${index + 1}`} />

          {question.kind === "essay" ? (
            <div className="essay-box">
              <label className="sr-only" htmlFor={`essay-${question.id}`}>
                Bài làm câu {index + 1}
              </label>
              <textarea
                id={`essay-${question.id}`}
                className={pages ? "input textarea essay-input is-short" : "input textarea essay-input"}
                rows={pages ? 6 : 12}
                value={draft.text}
                maxLength={20000}
                placeholder={pages ? "Gõ bài làm ở đây, hoặc viết ra giấy rồi chụp ảnh ở bên dưới." : "Nhập bài làm. Nội dung được lưu tự động khi bạn ngừng gõ."}
                onChange={(event) => update(question.id, { choice_ids: [], text: event.target.value }, false)}
                onBlur={() => void flush()}
                onPaste={(event) => {
                  if (initial.proctoring) report("paste", `Dán ${event.clipboardData.getData("text").length} ký tự vào câu ${index + 1}`);
                }}
              />
              <p className="essay-count">{draft.text.trim() ? draft.text.trim().split(/\s+/).length : 0} từ</p>
              {pages && port.photos && (
                <PhotoAnswer
                  key={question.id}
                  pages={pages}
                  questionId={question.id}
                  number={index + 1}
                  link={port.photos.link}
                  closeAfter={initial.proctoring ? PHONE_OPEN : undefined}
                  onPhone={usingPhone}
                  onCamera={openingCamera}
                />
              )}
            </div>
          ) : question.kind === "short" ? (
            <div className="short-box">
              <label className="field-label" htmlFor={`short-${question.id}`}>
                Câu trả lời
              </label>
              <input
                key={question.id}
                id={`short-${question.id}`}
                className="input short-input"
                autoComplete="off"
                value={draft.text}
                maxLength={200}
                placeholder="Nhập số hoặc từ"
                onChange={(event) => update(question.id, { choice_ids: [], text: event.target.value }, false)}
                onBlur={() => void flush()}
                onKeyDown={(event) => {
                  if (event.key === "Enter" && index < questions.length - 1) goTo(index + 1);
                }}
              />
            </div>
          ) : (
            <div className="options" role={question.kind === "multiple" ? "group" : "radiogroup"} aria-labelledby="question-text">
              {question.choices.map((choice, position) => (
                <button
                  key={choice.id}
                  type="button"
                  role={question.kind === "multiple" ? "checkbox" : "radio"}
                  // Nhóm một đáp án theo đúng quy ước của trình đọc màn hình: Tab vào nhóm, mũi tên để đổi phương án.
                  tabIndex={question.kind === "multiple" || choice.id === (draft.choice_ids[0] ?? question.choices[0].id) ? 0 : -1}
                  onKeyDown={(event) => {
                    const step = { ArrowDown: 1, ArrowRight: 1, ArrowUp: -1, ArrowLeft: -1 }[event.key];
                    if (!step || question.kind === "multiple") return;
                    event.preventDefault();
                    const next = (position + step + question.choices.length) % question.choices.length;
                    update(question.id, { choice_ids: [question.choices[next].id], text: "" }, true);
                    (event.currentTarget.parentElement?.children[next] as HTMLElement | undefined)?.focus();
                  }}
                  aria-checked={draft.choice_ids.includes(choice.id)}
                  className={`option ${question.kind === "multiple" ? "option-multi" : ""} ${draft.choice_ids.includes(choice.id) ? "is-selected" : ""}`}
                  onClick={() => choose(choice.id)}
                >
                  <span className="option-bubble">{LETTERS[position]}</span>
                  <span className="option-text">
                    <RichText text={choice.content} />
                  </span>
                </button>
              ))}
            </div>
          )}

          <div className="question-actions">
            <button type="button" className="btn btn-secondary" onClick={() => goTo(index - 1)} disabled={index === 0}>
              Câu trước
            </button>
            {index < questions.length - 1 ? (
              <button type="button" className="btn btn-primary" onClick={() => goTo(index + 1)}>
                Câu tiếp theo
              </button>
            ) : (
              <button type="button" className="btn btn-primary" onClick={review}>
                Nộp bài
              </button>
            )}
          </div>
          {(question.kind === "single" || question.kind === "multiple") && <p className="keyboard-hint">Phím tắt: A, B, C, D để chọn phương án.</p>}
        </section>

        <aside className="answer-panel" aria-label="Danh sách câu">
          {!narrow && proctor}
          <p className="answer-panel-title">Phiếu trả lời</p>
          <ol className="answer-grid">
            {questions.map((item, i) => (
              <li key={item.id}>
                <button
                  type="button"
                  className={`answer-cell ${answered(item.id) ? "is-answered" : ""} ${i === index ? "is-current" : ""} ${flags.has(item.id) ? "is-flagged" : ""}`}
                  onClick={() => goTo(i)}
                  aria-label={`Câu ${i + 1}${answered(item.id) ? ", đã trả lời" : ", chưa làm"}${flags.has(item.id) ? ", đã đánh dấu" : ""}`}
                  aria-current={i === index ? "step" : undefined}
                >
                  <span>{i + 1}</span>
                  <em>
                    {item.kind === "essay" || item.kind === "short"
                      ? answered(item.id)
                        ? item.kind === "short" ? "✓" : "TL"
                        : ""
                      : (drafts[item.id]?.choice_ids ?? [])
                          .map((cid) => LETTERS[item.choices.findIndex((choice) => choice.id === cid)])
                          .sort()
                          .join("")}
                  </em>
                </button>
              </li>
            ))}
          </ol>
          <p className="answer-panel-meta">
            Đã làm {questions.length - unanswered}/{questions.length} câu
            {flags.size > 0 && `, đánh dấu ${flags.size}`}
          </p>
          <Button type="button" block loading={submitting} onClick={review}>
            Nộp bài
          </Button>
        </aside>
      </main>

      <Modal open={confirming} title="Nộp bài?" onClose={() => setConfirming(false)}>
        <div className="confirm-body">
          {unanswered > 0 ? (
            <p>
              Bạn còn <b>{unanswered} câu chưa làm</b>
              {flags.size > 0 && ` và ${flags.size} câu đánh dấu xem lại`}. Sau khi nộp sẽ không sửa được nữa.
            </p>
          ) : (
            <p>Bạn đã trả lời tất cả {questions.length} câu{flags.size > 0 && `, còn ${flags.size} câu đánh dấu xem lại`}. Sau khi nộp sẽ không sửa được nữa.</p>
          )}
          {pages && pages.outgoing.length > 0 && (
            <p className="field-error" role="alert">
              Còn {pages.outgoing.length} ảnh chưa gửi xong. Chờ gửi xong hoặc bấm Gửi lại rồi hãy nộp.
            </p>
          )}
          <p className="filter-hint">Còn {clock(left)}.</p>
        </div>
        <div className="form-actions form-actions-end">
          <button type="button" className="btn btn-quiet" onClick={() => setConfirming(false)}>
            Làm tiếp
          </button>
          <Button
            type="button"
            loading={submitting}
            onClick={() => {
              setConfirming(false);
              void submit(false);
            }}
          >
            Nộp bài
          </Button>
        </div>
      </Modal>
    </div>
  );
}
