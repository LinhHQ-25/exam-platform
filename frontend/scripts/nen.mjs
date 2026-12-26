// Nén sẵn các tệp của bản build. Máy chủ chỉ việc gửi bản nén, không tốn CPU nén lại cho từng người.
import { readdir, readFile, stat, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { promisify } from "node:util";
import { brotliCompress, constants, gzip } from "node:zlib";

const dist = fileURLToPath(new URL("../dist", import.meta.url));
const TYPES = /\.(js|mjs|css|html|svg|json|wasm)$/;
const br = promisify(brotliCompress);
const gz = promisify(gzip);

let before = 0;
let after = 0;
for (const name of await readdir(dist, { recursive: true })) {
  const path = join(dist, name);
  if (!TYPES.test(name) || (await stat(path)).size < 1024) continue;
  const data = await readFile(path);
  // Mức 11 nhỏ hơn mức 9 vài phần trăm nhưng lâu gấp nhiều lần với tệp wasm chục MB.
  const quality = data.length > 1_000_000 ? 9 : 11;
  const small = await br(data, { params: { [constants.BROTLI_PARAM_QUALITY]: quality, [constants.BROTLI_PARAM_SIZE_HINT]: data.length } });
  await writeFile(`${path}.br`, small);
  await writeFile(`${path}.gz`, await gz(data, { level: 9 }));
  before += data.length;
  after += small.length;
}
console.log(`Nén sẵn: ${(before / 1e6).toFixed(1)} MB còn ${(after / 1e6).toFixed(1)} MB`);
