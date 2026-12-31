/*
  Nhận ra điện thoại, sách vở và người khác trong khung hình, chạy hoàn toàn trên trình duyệt.
  Hình ảnh không rời khỏi thiết bị; trang chỉ nhận về tên vật và vị trí.
*/
import { alarmsIn, AlarmFilter, readDetections, type ModelInfo, type ObjectAlarm, type Seen } from "./objectRules";
import type { FromWorker, ToWorker } from "./objects.worker";
import { keepPlaying } from "./proctor";

const FOLDER = "/mo-hinh";
const EVERY = 1500; // mili giây giữa hai lần kiểm tra
const TOO_SLOW = 4000; // máy tính một khung lâu hơn mức này thì tắt, để không làm chậm việc làm bài

let known: Promise<ModelInfo | null> | null = null;

/** Thông tin mô hình trên máy chủ, hoặc null nếu máy chủ không cài mô hình này. */
export function modelInfo(): Promise<ModelInfo | null> {
  known ??= fetch(`${FOLDER}/giam-sat.json`)
    .then((response) => (response.ok ? (response.json() as Promise<ModelInfo>) : null))
    .catch(() => null);
  return known;
}

let file: Promise<ArrayBuffer> | null = null;

/** Tải mô hình (khoảng 15 MB) một lần cho cả buổi, từ bước kiểm tra camera tới lúc làm bài. */
function modelFile(info: ModelInfo): Promise<ArrayBuffer> {
  file ??= fetch(`${FOLDER}/giam-sat.onnx?v=${info.sha256.slice(0, 12)}`).then((response) => {
    if (!response.ok) throw new Error("không tải được mô hình");
    return response.arrayBuffer();
  });
  file.catch(() => (file = null));
  return file;
}

export type ObjectState = "loading" | "on" | "off";

export class ObjectWatcher {
  private worker: Worker | null = null;
  private filter = new AlarmFilter();
  private canvas = document.createElement("canvas");
  private timer = 0;
  private slow = 0;

  constructor(
    private video: HTMLVideoElement,
    private options: {
      openBook: boolean;
      onState: (state: ObjectState) => void;
      onSeen?: (seen: Seen[], ms: number) => void;
      onAlarm?: (kind: ObjectAlarm) => void;
    },
  ) {}

  async start() {
    const { onState } = this.options;
    onState("loading");
    const worker = new Worker(new URL("./objects.worker.ts", import.meta.url), { type: "module" });
    this.worker = worker;
    try {
      const info = await modelInfo();
      if (!info) throw new Error("không có mô hình");
      const model = (await modelFile(info)).slice(0); // bản sao này được chuyển hẳn sang luồng của mô hình
      if (this.worker !== worker) return;
      worker.onmessage = (event: MessageEvent<FromWorker>) => this.receive(event.data, info);
      const load: ToWorker = { type: "load", model };
      worker.postMessage(load, [model]);
    } catch {
      if (this.worker === worker) this.turnOff();
    }
  }

  private receive(message: FromWorker, info: ModelInfo) {
    if (message.type === "failed") return this.turnOff();
    if (message.type === "ready") {
      this.options.onState("on");
      return this.look(info);
    }
    const seen = readDetections(message.scores, message.boxes, info);
    this.options.onSeen?.(seen, message.ms);
    for (const kind of this.filter.push(alarmsIn(seen, this.options.openBook))) this.options.onAlarm?.(kind);
    this.slow = message.ms > TOO_SLOW ? this.slow + 1 : 0;
    if (this.slow >= 3) return this.turnOff();
    // Máy yếu thì giãn nhịp ra, để mô hình không chiếm quá một phần ba thời gian của một nhân CPU.
    this.timer = window.setTimeout(() => this.look(info), Math.max(EVERY - message.ms, message.ms * 2));
  }

  private look(info: ModelInfo) {
    if (!this.worker) return;
    keepPlaying(this.video);
    const context = this.video.readyState >= 2 && !document.hidden ? this.canvas.getContext("2d", { willReadFrequently: true }) : null;
    if (!context) {
      this.timer = window.setTimeout(() => this.look(info), EVERY);
      return;
    }
    if (this.canvas.width !== info.input) this.canvas.width = this.canvas.height = info.input;
    context.drawImage(this.video, 0, 0, info.input, info.input);
    const { data } = context.getImageData(0, 0, info.input, info.input);
    const run: ToWorker = { type: "run", size: info.input, pixels: data };
    this.worker.postMessage(run, [data.buffer]);
  }

  private turnOff() {
    this.stop();
    this.options.onState("off");
  }

  stop() {
    window.clearTimeout(this.timer);
    this.worker?.terminate();
    this.worker = null;
  }
}
