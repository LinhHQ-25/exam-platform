// Chép bộ nhận diện khuôn mặt (WebAssembly) từ node_modules vào public để trang tự phục vụ, không phụ thuộc CDN.
// Bộ chạy mô hình ONNX thì Vite tự đóng gói vào /assets.
import { cp, mkdir, readdir } from "node:fs/promises";

const root = new URL("..", import.meta.url);
const source = new URL("node_modules/@mediapipe/tasks-vision/wasm/", root);
const target = new URL("public/mediapipe/wasm/", root);
await mkdir(target, { recursive: true });
for (const name of await readdir(source)) {
  if (name.startsWith("vision_wasm_")) await cp(new URL(name, source), new URL(name, target));
}
