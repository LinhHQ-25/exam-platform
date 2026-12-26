import { Camera, CheckCircle2 } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { Link, useNavigate, useParams } from "react-router-dom";

import { errorText } from "../api";
import { stateBadge } from "../components/AssignmentList";
import Button from "../components/Button";
import PageLoading from "../components/PageLoading";
import { assignmentsApi, dateTime, points, relative, SHOW_RESULT_LABEL } from "../lms";
import { modelInfo, ObjectWatcher, type ObjectState } from "../objects";
import type { ObjectClass, Seen } from "../objectRules";
import { openCamera } from "../proctor";
import { useDocumentTitle } from "../useDocumentTitle";
import { useLoad } from "../useLoad";
import PageProblem from "../components/PageProblem";

const SEEN_LABEL: Record<ObjectClass, string> = { person: "Người", phone: "Điện thoại", book: "Sách vở" };

function CameraCheck({ openBook, onReady }: { openBook: boolean; onReady: (ok: boolean) => void }) {
  const videoRef = useRef<HTMLVideoElement>(null);
  const [state, setState] = useState<"idle" | "asking" | "ok" | "denied">("idle");
  const streamRef = useRef<MediaStream | null>(null);

  const watcherRef = useRef<ObjectWatcher | null>(null);
  const [objects, setObjects] = useState<ObjectState>("off");
  const [seen, setSeen] = useState<Seen[]>([]);
  const [installed, setInstalled] = useState(false);
  const [ratio, setRatio] = useState(4 / 3);

  useEffect(() => {
    void modelInfo().then((info) => setInstalled(info !== null));
    return () => {
      watcherRef.current?.stop();
      streamRef.current?.getTracks().forEach((track) => track.stop());
    };
  }, []);

  async function check() {
    setState("asking");
    try {
      const stream = await openCamera();
      streamRef.current = stream;
      if (videoRef.current) videoRef.current.srcObject = stream;
      setState("ok");
      onReady(true);
      if (installed && videoRef.current) {
        // Chạy thử ngay ở đây: sinh viên thấy đúng những gì hệ thống nhận ra, và mô hình được tải sẵn trước giờ làm bài.
        watcherRef.current = new ObjectWatcher(videoRef.current, { openBook, onState: setObjects, onSeen: setSeen });
        void watcherRef.current.start();
      }
    } catch {
      setState("denied");
      onReady(false);
    }
  }

  return (
    <div className="camera-check">
      <div className="camera-frame" style={{ aspectRatio: ratio }}>
        <video
          ref={videoRef}
          onLoadedMetadata={(event) => setRatio(event.currentTarget.videoWidth / event.currentTarget.videoHeight || 4 / 3)}
          autoPlay
          playsInline
          muted
          aria-label="Hình từ camera của bạn" />
        {objects === "on" &&
          seen.map((item, index) => (
            // Hình được lật như soi gương nên khung cũng lật theo.
            <span
              key={index}
              className={`camera-box camera-box-${item.kind}`}
              style={{ left: `${(1 - item.x - item.w) * 100}%`, top: `${item.y * 100}%`, width: `${item.w * 100}%`, height: `${item.h * 100}%` }}
            >
              <b>{SEEN_LABEL[item.kind]}</b>
            </span>
          ))}
        {state !== "ok" && (
          <span className="camera-placeholder">
            <Camera className="ic" aria-hidden="true" />
          </span>
        )}
      </div>
      <div>
        <p className="camera-title">Kiểm tra camera</p>
        <p>
          Bài kiểm tra có giám sát. Việc nhận diện chạy ngay trên thiết bị của bạn; hình ảnh không được ghi lại hay gửi đi. Giảng viên chỉ
          nhận cảnh báo khi không thấy khuôn mặt, có người khác
          {installed ? (openBook ? ", có điện thoại" : ", có điện thoại, có sách vở") : ""} hoặc bạn rời trang làm bài.
        </p>
        {state === "ok" ? (
          <p className="camera-ok">
            <CheckCircle2 className="ic ic-small" aria-hidden="true" /> Camera hoạt động bình thường. Giữ khuôn mặt trong khung hình khi làm bài.
            {objects === "loading" && " Đang tải phần nhận diện vật."}
          </p>
        ) : state === "denied" ? (
          <p className="camera-denied" role="alert">
            Trình duyệt chưa cấp quyền camera. Bấm biểu tượng ổ khoá trên thanh địa chỉ để cho phép rồi thử lại. Bạn vẫn
            có thể làm bài, nhưng giảng viên sẽ nhận cảnh báo mất camera.
          </p>
        ) : null}
        {state !== "ok" && (
          <Button type="button" variant="secondary" loading={state === "asking"} onClick={() => void check()}>
            {state === "denied" ? "Thử lại" : "Bật camera để kiểm tra"}
          </Button>
        )}
      </div>
    </div>
  );
}

export default function AssignmentIntroPage() {
  const { id } = useParams();
  const assignmentId = Number(id);
  const navigate = useNavigate();
  const { data, error, loading, reload } = useLoad(() => assignmentsApi.get(assignmentId), [assignmentId]);
  const [cameraChecked, setCameraChecked] = useState(false);
  const [busy, setBusy] = useState(false);
  const [failure, setFailure] = useState("");
  useDocumentTitle(data?.title ?? "Bài được giao");

  if (loading && !data) return <PageLoading />;
  if (error?.status === 404 || !data) return <PageProblem error={error} onRetry={() => void reload()} />;
  const badge = stateBadge(data);

  async function start() {
    setBusy(true);
    setFailure("");
    if (data!.proctoring && document.fullscreenEnabled && !document.fullscreenElement) {
      await document.documentElement.requestFullscreen().catch(() => undefined);
    }
    try {
      const attempt = await assignmentsApi.start(data!.id);
      navigate(`/lam-bai/${attempt.id}`);
    } catch (caught) {
      if (document.fullscreenElement) await document.exitFullscreen().catch(() => undefined);
      setFailure(errorText(caught, "Không vào được bài. Thử lại."));
      setBusy(false);
    }
  }

  // Đang làm dở mà giảng viên đóng bài sớm, hoặc bài được mở lại, thì vẫn vào làm tiếp được.
  const canStart = data.my_status === "in_progress" || (data.state === "open" && data.my_status === "not_started");

  return (
    <div className="page page-wide">
      <nav className="breadcrumb" aria-label="Vị trí">
        <Link to="/bai-tap">Bài được giao</Link>
        <span aria-hidden="true">/</span>
        <span aria-current="page">{data.title}</span>
      </nav>
      <header className="intro-head">
        <span className={`status-pill status-${badge.tone}`}>{badge.label}</span>
        <h1 className="page-title">{data.title}</h1>
        <p className="page-intro">
          {data.class_name}
          {data.course_name ? `, ${data.course_name}` : ""}
        </p>
      </header>

      <div className="intro-layout">
      <div className="intro-main">

      {data.description && (
        <section className="settings-block intro-note" aria-labelledby="loi-dan">
          <h2 id="loi-dan" className="block-title">
            Lời dặn của giảng viên
          </h2>
          <p>{data.description}</p>
        </section>
      )}

      <section className="settings-block intro-rules" aria-labelledby="luu-y">
        <h2 id="luu-y" className="block-title">
          Trước khi bắt đầu
        </h2>
        <ul className="check-list">
          <li>Mỗi sinh viên có một lượt làm bài. Thời gian vẫn được tính khi bạn đóng trang giữa chừng.</li>
          <li>Câu trả lời được lưu ngay sau mỗi lần chọn. Khi mất kết nối, bạn có thể vào lại và tiếp tục làm bài.</li>
          <li>Khi hết giờ, bài được tự động nộp với các câu đã lưu.</li>
          <li>Câu nhiều đáp án chỉ được tính điểm khi chọn đúng và đủ tất cả đáp án.</li>
          <li>Xem điểm và đáp án: {SHOW_RESULT_LABEL[data.show_result].toLowerCase()}.</li>
          {data.show_result !== "never" && (
            <li>{data.appeal_days ? `Phúc khảo được nhận trong ${data.appeal_days} ngày kể từ khi có điểm.` : "Bài này không nhận phúc khảo."}</li>
          )}
        </ul>
      </section>

      {data.proctoring && canStart && <CameraCheck openBook={data.open_book} onReady={() => setCameraChecked(true)} />}
      </div>
      <aside className="intro-aside panel">
        <p className="intro-aside-label">
          Mở {dateTime(data.opens_at)}, đóng {dateTime(data.closes_at)}
        </p>
        <p className="intro-aside-time">{data.state === "upcoming" ? relative(data.opens_at, "mở sau") : data.state === "open" ? relative(data.closes_at, "còn") : "Đã đóng"}</p>
        <dl className="intro-aside-facts">
          <div>
            <dt>Số câu</dt>
            <dd>{data.question_count}</dd>
          </div>
          <div>
            <dt>Tổng điểm</dt>
            <dd>{points(data.total_points)}</dd>
          </div>
          <div>
            <dt>Thời lượng</dt>
            <dd>{data.duration_minutes} phút</dd>
          </div>
          <div>
            <dt>Giám sát</dt>
            <dd>{data.proctoring ? "Có camera" : "Không"}</dd>
          </div>
          {data.proctoring && (
            <div className="fact-wide">
              <dt>Tài liệu giấy</dt>
              <dd>{data.open_book ? "Được dùng" : "Không được dùng"}</dd>
            </div>
          )}
        </dl>

      {failure && (
        <div className="alert alert-danger" role="alert">
          {failure}
        </div>
      )}

      <div className="intro-actions">
        {data.my_status === "submitted" && data.my_attempt_id ? (
          <Link className="btn btn-primary btn-large" to={`/ket-qua/${data.my_attempt_id}`}>
            Xem kết quả
          </Link>
        ) : canStart ? (
          <>
            <Button className="btn-large" loading={busy} disabled={data.proctoring && !cameraChecked} onClick={() => void start()}>
              {data.my_status === "in_progress" ? "Làm tiếp" : "Bắt đầu làm bài"}
            </Button>
            {data.proctoring && !cameraChecked && <p className="filter-hint">Kiểm tra camera trước khi bắt đầu.</p>}
          </>
        ) : data.state === "upcoming" ? (
          <p className="intro-wait">Bài mở lúc {dateTime(data.opens_at)}. Quay lại trang này khi tới giờ.</p>
        ) : (
          <p className="intro-wait">Bài đã đóng, bạn chưa làm bài này.</p>
        )}
      </div>
      </aside>
      </div>
    </div>
  );
}
