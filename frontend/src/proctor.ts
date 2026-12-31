/*
  Giám sát khi làm bài, chạy hoàn toàn trên trình duyệt của sinh viên.
  Phần này đếm số khuôn mặt bằng MediaPipe; điện thoại và sách vở do objects.ts nhận ra. Không ghi hình, không gửi ảnh đi.
  Chỉ các sự kiện (không thấy mặt, nhiều mặt, rời trang...) được gửi về máy chủ.
*/
import type { ReportedEvent } from "./lms";

const WASM_URL = "/mediapipe/wasm";
const LOCAL_MODEL = "/mediapipe/blaze_face_short_range.tflite";
// Chỉ dùng khi máy chủ chưa tải được mô hình về (xem scripts/tai-anh.mjs).
const REMOTE_MODEL =
  "https://storage.googleapis.com/mediapipe-models/face_detector/blaze_face_short_range/float16/1/blaze_face_short_range.tflite";

export type FaceState = "loading" | "ok" | "none" | "many" | "unavailable";

interface Detector {
  detectForVideo(video: HTMLVideoElement, timestamp: number): { detections: unknown[] };
  close(): void;
}

async function loadModel(): Promise<Uint8Array> {
  for (const url of [LOCAL_MODEL, REMOTE_MODEL]) {
    try {
      const response = await fetch(url);
      if (response.ok) return new Uint8Array(await response.arrayBuffer());
    } catch {
      // Thử nguồn tiếp theo.
    }
  }
  throw new Error("Không tải được mô hình nhận diện khuôn mặt");
}

async function createDetector(): Promise<Detector> {
  const vision = await import("@mediapipe/tasks-vision");
  const files = await vision.FilesetResolver.forVisionTasks(WASM_URL);
  return vision.FaceDetector.createFromOptions(files, {
    baseOptions: { modelAssetBuffer: await loadModel(), delegate: "CPU" },
    runningMode: "VIDEO",
    minDetectionConfidence: 0.5,
  }) as unknown as Promise<Detector>;
}

export async function openCamera(): Promise<MediaStream> {
  return navigator.mediaDevices.getUserMedia({ video: { width: { ideal: 640 }, height: { ideal: 480 }, facingMode: "user" }, audio: false });
}

/**
 * Cho hình chạy bằng play() chứ không dùng thuộc tính autoplay: với autoplay, trình duyệt tự dừng hình khi khung camera
 * bị cuộn khuất, và phần nhận diện sẽ nhìn mãi một hình cũ. Gọi lại được nhiều lần, hình đang chạy thì không đổi gì.
 */
export function keepPlaying(video: HTMLVideoElement): void {
  if (video.paused) void video.play().catch(() => undefined);
}

/**
 * Theo dõi khuôn mặt mỗi giây. Không thấy mặt liên tục 5 giây, hoặc thấy từ hai mặt trở lên
 * trong 2 lần kiểm tra liền nhau thì báo sự kiện. Máy chủ tự gộp sự kiện lặp trong 10 giây.
 */
export class FaceWatcher {
  private detector: Detector | null = null;
  private timer = 0;
  private missing = 0;
  private crowded = 0;
  private stopped = false;

  constructor(
    private video: HTMLVideoElement,
    private onState: (state: FaceState) => void,
    private onEvent: (kind: ReportedEvent, detail: string) => void = () => undefined,
  ) {}

  async start() {
    this.onState("loading");
    try {
      this.detector = await createDetector();
    } catch {
      this.onState("unavailable");
      return;
    }
    if (this.stopped) {
      this.detector.close();
      return;
    }
    this.timer = window.setInterval(() => this.tick(), 1000);
  }

  private tick() {
    keepPlaying(this.video);
    if (!this.detector || this.video.readyState < 2) return;
    let faces = 0;
    try {
      faces = this.detector.detectForVideo(this.video, performance.now()).detections.length;
    } catch {
      return;
    }
    if (faces === 0) {
      this.missing += 1;
      this.crowded = 0;
      this.onState("none");
      if (this.missing === 5) this.onEvent("no_face", "Không thấy khuôn mặt khoảng 5 giây");
    } else if (faces > 1) {
      this.crowded += 1;
      this.missing = 0;
      this.onState("many");
      if (this.crowded === 2) this.onEvent("multi_face", `Thấy ${faces} khuôn mặt`);
    } else {
      this.missing = 0;
      this.crowded = 0;
      this.onState("ok");
    }
  }

  stop() {
    this.stopped = true;
    window.clearInterval(this.timer);
    this.detector?.close();
    this.detector = null;
  }
}
