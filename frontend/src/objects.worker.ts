/// <reference lib="webworker" />
import * as ort from "onnxruntime-web/wasm";

// Chạy trong luồng riêng nên trang làm bài không bị khựng khi mô hình đang tính.
let session: ort.InferenceSession | null = null;

export type ToWorker = { type: "load"; model: ArrayBuffer } | { type: "run"; size: number; pixels: Uint8ClampedArray };
export type FromWorker = { type: "ready" } | { type: "failed"; message: string } | { type: "result"; scores: Float32Array; boxes: Float32Array; ms: number };

const reply = (message: FromWorker, transfer: Transferable[] = []) => postMessage(message, { transfer });

async function load(model: ArrayBuffer) {
  ort.env.wasm.numThreads = 1; // nhiều luồng cần trang ở chế độ cách ly nguồn gốc, đổi lại chỉ nhanh hơn chút ít
  session = await ort.InferenceSession.create(model, { executionProviders: ["wasm"] });
  reply({ type: "ready" });
}

async function run(size: number, pixels: Uint8ClampedArray) {
  if (!session) return;
  const started = performance.now();
  const plane = size * size;
  const input = new Float32Array(plane * 3);
  for (let i = 0; i < plane; i += 1) {
    input[i] = pixels[i * 4] / 255;
    input[i + plane] = pixels[i * 4 + 1] / 255;
    input[i + plane * 2] = pixels[i * 4 + 2] / 255;
  }
  const output = await session.run({ image: new ort.Tensor("float32", input, [1, 3, size, size]) });
  // Chép ra mảng riêng: bộ nhớ của wasm không chuyển sang luồng khác được.
  const scores = Float32Array.from(output.scores.data as Float32Array);
  const boxes = Float32Array.from(output.boxes.data as Float32Array);
  reply({ type: "result", scores, boxes, ms: performance.now() - started }, [scores.buffer, boxes.buffer]);
}

self.onmessage = (event: MessageEvent<ToWorker>) => {
  const message = event.data;
  const work = message.type === "load" ? load(message.model) : run(message.size, message.pixels);
  work.catch((error: unknown) => reply({ type: "failed", message: String(error) }));
};
