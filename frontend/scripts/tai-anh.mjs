// Tải ảnh nền của trang giới thiệu từ Unsplash về public/anh/truong (giấy phép: unsplash.com/license).
// Ảnh đã có thì bỏ qua, nên chạy lại bao nhiêu lần cũng được.
import { existsSync } from "node:fs";
import { mkdir, readFile, writeFile } from "node:fs/promises";

const root = new URL("..", import.meta.url);
const photos = JSON.parse(await readFile(new URL("src/data/photos.json", root), "utf8"));
const folder = new URL("public/anh/truong/", root);
await mkdir(folder, { recursive: true });

let failed = 0;
for (const [name, photo] of Object.entries(photos)) {
  for (const width of photo.wide ? [800, 1600, 2400] : [800, 1600]) {
    const target = new URL(`${name}-${width}.webp`, folder);
    if (existsSync(target)) continue;
    const query = [photo.crop, `w=${width}`, "q=72", "fm=webp"].filter(Boolean).join("&");
    try {
      const response = await fetch(`https://images.unsplash.com/photo-${photo.id}?${query}`, { signal: AbortSignal.timeout(30000) });
      const type = response.headers.get("content-type") ?? "";
      if (!response.ok || !type.startsWith("image/")) throw new Error(`HTTP ${response.status}`);
      await writeFile(target, Buffer.from(await response.arrayBuffer()));
      console.log(`Da tai ${name}-${width}.webp`);
    } catch (error) {
      failed += 1;
      console.warn(`Chua tai duoc ${name}-${width}.webp (${error.message})`);
    }
  }
}

// Mô hình nhận diện khuôn mặt của MediaPipe (Apache 2.0), dùng khi thi có giám sát.
const model = new URL("public/mediapipe/blaze_face_short_range.tflite", root);
if (!existsSync(model)) {
  await mkdir(new URL("public/mediapipe/", root), { recursive: true });
  try {
    const response = await fetch(
      "https://storage.googleapis.com/mediapipe-models/face_detector/blaze_face_short_range/float16/1/blaze_face_short_range.tflite",
      { signal: AbortSignal.timeout(30000) },
    );
    if (!response.ok) throw new Error(`HTTP ${response.status}`);
    await writeFile(model, Buffer.from(await response.arrayBuffer()));
    console.log("Da tai mo hinh nhan dien khuon mat");
  } catch (error) {
    failed += 1;
    console.warn(`Chua tai duoc mo hinh nhan dien khuon mat (${error.message})`);
  }
}

const rows = Object.values(photos).map((p) => `| ${p.place} | ${p.author} | https://unsplash.com/photos/${p.page} |`);
await writeFile(
  new URL("NGUON-ANH.md", folder),
  `# Nguồn ảnh\n\nẢnh lấy từ Unsplash, dùng miễn phí theo Unsplash License (https://unsplash.com/license).\n\n| Nội dung | Tác giả | Trang gốc |\n| --- | --- | --- |\n${rows.join("\n")}\n`,
);
if (failed) console.warn("Trang web se tam lay cac tep nay truc tiep tu nguon goc. Chay lai de tai tiep.");
