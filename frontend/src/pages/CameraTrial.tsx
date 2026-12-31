import { useEffect, useRef, useState } from "react";

import { addCheck, describe, emptyTally, SITUATIONS, trialText, type Situation, type Tally } from "../cameraTrial";
import Button from "../components/Button";
import CameraView from "../components/CameraView";
import CopyButton from "../components/CopyButton";
import { AlarmFilter, alarmsIn, type ModelInfo, type Seen } from "../objectRules";
import { modelInfo, ObjectWatcher, type ObjectState } from "../objects";
import { keepPlaying, openCamera } from "../proctor";
import { useDocumentTitle } from "../useDocumentTitle";

const PREPARE = 5; // giây để lấy sách, cầm điện thoại
const MEASURE = 45; // giây cho mỗi tình huống, khoảng 30 lần kiểm tra

interface Run {
  situation: Situation;
  stage: "prepare" | "measure";
  started: number;
}

/** Giảng viên xem hệ thống nhận ra gì qua camera của máy này, và đo xem nó nhận đúng, báo nhầm bao nhiêu. */
export default function CameraTrialPage() {
  useDocumentTitle("Thử giám sát bằng camera");
  const videoRef = useRef<HTMLVideoElement>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const watcherRef = useRef<ObjectWatcher | null>(null);
  const filterRef = useRef(new AlarmFilter());
  const [model, setModel] = useState<ModelInfo | null | undefined>(undefined);
  const [camera, setCamera] = useState<"idle" | "asking" | "on" | "denied">("idle");
  const [objects, setObjects] = useState<ObjectState>("off");
  const [seen, setSeen] = useState<Seen[]>([]);
  const [tallies, setTallies] = useState<Record<string, Tally | undefined>>({});
  const [run, setRun] = useState<Run | null>(null);
  const [now, setNow] = useState(Date.now);
  const runRef = useRef(run);
  runRef.current = run;

  useEffect(() => {
    void modelInfo().then(setModel);
    return () => {
      watcherRef.current?.stop();
      streamRef.current?.getTracks().forEach((track) => track.stop());
    };
  }, []);

  useEffect(() => {
    if (!run) return;
    const length = (run.stage === "prepare" ? PREPARE : MEASURE) * 1000;
    const timer = window.setInterval(() => {
      const time = Date.now();
      setNow(time);
      if (time < run.started + length) return;
      if (run.stage === "measure") return setRun(null);
      filterRef.current = new AlarmFilter();
      setRun({ ...run, stage: "measure", started: time });
    }, 200);
    return () => window.clearInterval(timer);
  }, [run]);

  function receive(items: Seen[], ms: number) {
    setSeen(items);
    const current = runRef.current;
    if (current?.stage !== "measure") return;
    const { key, expect } = current.situation;
    const alarms = alarmsIn(items, false);
    const check = { alarms, raised: filterRef.current.push(alarms), second: Math.round((Date.now() - current.started) / 1000), ms };
    setTallies((all) => ({ ...all, [key]: addCheck(all[key] ?? emptyTally(), expect, check) }));
  }

  async function turnOn() {
    setCamera("asking");
    try {
      streamRef.current = await openCamera();
      videoRef.current!.srcObject = streamRef.current;
      keepPlaying(videoRef.current!);
      setCamera("on");
      watcherRef.current = new ObjectWatcher(videoRef.current!, { openBook: false, onState: setObjects, onSeen: receive });
      void watcherRef.current.start();
    } catch {
      setCamera("denied");
    }
  }

  function begin(situation: Situation) {
    setTallies((all) => ({ ...all, [situation.key]: undefined }));
    setNow(Date.now());
    setRun({ situation, stage: "prepare", started: Date.now() });
    // Điện thoại: đưa khung camera về lại tầm mắt để thấy đếm ngược.
    videoRef.current?.parentElement?.scrollIntoView({ block: "nearest", behavior: "smooth" });
  }

  function cancel(situation: Situation) {
    setRun(null);
    setTallies((all) => ({ ...all, [situation.key]: undefined }));
  }

  const left = run ? Math.max(0, Math.ceil((run.started + (run.stage === "prepare" ? PREPARE : MEASURE) * 1000 - now) / 1000)) : 0;
  const measured = SITUATIONS.some((item) => tallies[item.key]?.checks) && !run;

  return (
    <div className="page page-wide">
      <h1 className="page-title">Thử giám sát bằng camera</h1>
      <p className="page-intro trial-intro">Xem hệ thống nhận ra gì qua camera của máy này trước khi dùng cho bài thi. Hình ảnh không được ghi lại hay gửi đi.</p>

      {model === null ? (
        <p className="alert">Máy chủ chưa cài mô hình nhận diện vật, nên bài có giám sát chỉ đếm khuôn mặt và ghi nhận rời trang.</p>
      ) : (
        <div className="trial">
          <section className="panel trial-camera" aria-label="Camera">
            <CameraView videoRef={videoRef} on={camera === "on"} seen={objects === "on" ? seen : []}>
              {run?.stage === "prepare" && (
                <span className="trial-count" role="status">
                  <b>{left}</b>
                  {run.situation.title}
                </span>
              )}
              {run?.stage === "measure" && <span className="trial-clock">Đang đo, còn {left} giây</span>}
            </CameraView>
            {camera === "denied" && (
              <p className="field-error" role="alert">
                Trình duyệt chưa cấp quyền camera. Bấm biểu tượng ổ khoá trên thanh địa chỉ để cho phép rồi thử lại.
              </p>
            )}
            {camera !== "on" ? (
              <Button type="button" loading={camera === "asking"} onClick={() => void turnOn()}>
                {camera === "denied" ? "Thử lại" : "Bật camera"}
              </Button>
            ) : objects === "loading" ? (
              <p role="status">Đang tải phần nhận diện, khoảng 15 MB.</p>
            ) : objects === "off" ? (
              <p className="field-error" role="alert">
                Máy này tính quá chậm hoặc trình duyệt không hỗ trợ, nên phần nhận diện vật đã tắt.
              </p>
            ) : (
              <p>Đưa điện thoại hoặc sách vào khung hình để xem thử. Khi thi, hệ thống chỉ báo khi thấy trong 2 trên 3 lần kiểm tra liền nhau.</p>
            )}
          </section>

          <section className="trial-steps" aria-labelledby="do-thu">
            <h2 id="do-thu" className="section-title">
              Đo thử
            </h2>
            <p className="trial-note">Mỗi tình huống đo {MEASURE} giây. Đo xong sẽ biết hệ thống nhận ra được bao nhiêu lần và có báo nhầm không.</p>
            <ol className="list-panel">
              {SITUATIONS.map((item) => {
                const tally = tallies[item.key];
                const running = run?.situation.key === item.key;
                return (
                  <li key={item.key} className={running ? "is-running" : undefined}>
                    <div>
                      <b>{item.title}</b>
                      <p>{tally ? describe(item.expect, tally) : item.todo}</p>
                      {running && (
                        <span className="study-bar">
                          <span className="study-bar-main" style={{ width: `${run.stage === "prepare" ? 0 : 100 - (100 * left) / MEASURE}%` }} />
                        </span>
                      )}
                    </div>
                    {running ? (
                      <button type="button" className="btn btn-secondary" onClick={() => cancel(item)}>
                        Dừng
                      </button>
                    ) : (
                      <button type="button" className="btn btn-secondary" disabled={objects !== "on" || run !== null} onClick={() => begin(item)}>
                        {tally ? "Đo lại" : "Bắt đầu"}
                      </button>
                    )}
                  </li>
                );
              })}
            </ol>
            {measured && <CopyButton className="btn btn-primary" label="Sao chép kết quả" text={trialText(tallies, model?.version ?? "", new Date())} />}
          </section>
        </div>
      )}
    </div>
  );
}
