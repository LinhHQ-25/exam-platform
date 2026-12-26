/**
 * Bộ vẽ ảnh nền chuyển động bằng WebGL2.
 * Ảnh mới nở ra từ một điểm với mép gợn như mặt nước ("bloom"), hoặc hiện sau cổng vòm đang mở ("arch").
 * Mọi điểm ảnh do card đồ hoạ tính, nên chuyển động trơn dù trang đang bận.
 */

export type Shape = "bloom" | "arch";

/** Phép chỉnh màu giống `filter` của CSS: xoay sắc (độ), độ bão hoà, tương phản. */
export interface Tone {
  hue: number;
  saturate: number;
  contrast: number;
}

export interface LiveScene {
  show(index: number): void;
  /** Ảnh ở vị trí này đã tải xong, đưa lên card đồ hoạ. */
  load(index: number, image: HTMLImageElement): Promise<void>;
  setVisible(visible: boolean): void;
  lean(x: number, y: number): void;
  /** Giữ ở trạng thái chưa mở cho tới khi người xem đi tới phần này. */
  setHeld(held: boolean): void;
  destroy(): void;
}

const VERTEX = `#version 300 es
in vec2 spot;
out vec2 v;
void main() {
  v = vec2(spot.x * 0.5 + 0.5, 0.5 - spot.y * 0.5);
  gl_Position = vec4(spot, 0.0, 1.0);
}`;

const FRAGMENT = `#version 300 es
precision highp float;
in vec2 v;
out vec4 color;
uniform sampler2D before, after;
uniform vec4 coverBefore, coverAfter;
uniform vec3 moveBefore, moveAfter;
uniform mat3 tone;
uniform float contrast, hasBefore, ratio, progress, time;
uniform vec2 origin;
uniform vec4 arch;

const vec3 BOARD = vec3(0.090, 0.314, 0.290);
const vec3 SUN = vec3(1.0, 0.788, 0.302);

vec3 photo(sampler2D image, vec2 at, vec4 cover, vec3 move) {
  at = (at - 0.5) / move.x + 0.5 + move.yz;
  vec3 c = tone * texture(image, at * cover.xy + cover.zw).rgb;
  return clamp((c - 0.5) * contrast + 0.5, 0.0, 1.0);
}

void main() {
  if (arch.z > 0.5) {
    float x = abs((v.x - 0.5) * ratio), y = 1.0 - v.y, spring = arch.y - arch.x;
    float gap = arch.x - (y < spring ? x : length(vec2(x, y - spring)));
    float soft = fwidth(gap) + 0.0008;
    float open = smoothstep(-soft, soft, gap);
    float line = smoothstep(-0.026 - soft, -0.026, gap) * (1.0 - smoothstep(-0.017, -0.017 + soft, gap));
    vec3 c = mix(BOARD, SUN, line * arch.w);
    color = vec4(open > 0.0 ? mix(c, photo(after, v, coverAfter, moveAfter), open) : c, 1.0);
    return;
  }

  vec2 q = vec2((v.x - origin.x) * ratio, v.y - origin.y);
  float d = length(q);
  vec2 away = q / max(d, 0.0001);
  float reach = length(vec2(max(origin.x, 1.0 - origin.x) * ratio, max(origin.y, 1.0 - origin.y)));
  float wave = (sin(q.x * 3.4 + time * 0.9 + 1.0) + sin(q.y * 4.3 - time * 0.8) + sin((q.x - q.y) * 2.7 + time * 0.6)) / 6.0;
  float edge = progress * (reach + 0.5) - 0.18 - d + wave * 0.42 * min(1.0, d * 1.8);
  float mask = smoothstep(-0.045, 0.045, edge);
  float ring = exp(-edge * edge / 0.022) * (1.0 - progress * progress);
  vec2 push = away / vec2(ratio, 1.0) * ring;

  vec3 next = mask > 0.0 ? photo(after, v - push * 0.085, coverAfter, moveAfter) : vec3(0.0);
  vec3 old = mask < 1.0 ? (hasBefore > 0.5 ? photo(before, v + push * 0.05, coverBefore, moveBefore) : BOARD) : vec3(0.0);
  color = vec4(mix(old, next, mask) + ring * mask * 0.09, 1.0);
}`;

const BLOOM_TIME = 1;
const ARCH_TIME = 1.5;

const soft = (from: number, to: number, x: number) => {
  const t = Math.max(0, Math.min(1, (x - from) / (to - from)));
  return t * t * t * (t * (t * 6 - 15) + 10);
};

/** Ma trận màu tương đương hue-rotate() rồi saturate() của CSS, xếp theo cột cho WebGL. */
function toneMatrix({ hue, saturate: s }: Tone): number[] {
  const [r, g, b] = [0.213, 0.715, 0.072];
  const c = Math.cos((hue * Math.PI) / 180);
  const n = Math.sin((hue * Math.PI) / 180);
  const turn = [
    [r + c * (1 - r) - n * r, g - c * g - n * g, b - c * b + n * (1 - b)],
    [r - c * r + n * 0.143, g + c * (1 - g) + n * 0.14, b - c * b - n * 0.283],
    [r - c * r - n * (1 - r), g - c * g + n * g, b + c * (1 - b) + n * b],
  ];
  const fade = [
    [r + (1 - r) * s, g - g * s, b - b * s],
    [r - r * s, g + (1 - g) * s, b - b * s],
    [r - r * s, g - g * s, b + (1 - b) * s],
  ];
  const out: number[] = [];
  for (let column = 0; column < 3; column++)
    for (let row = 0; row < 3; row++) out.push(fade[row].reduce((sum, value, k) => sum + value * turn[k][column], 0));
  return out;
}

interface Layer {
  texture: WebGLTexture;
  aspect: number;
  focus: [number, number];
}

export function createLiveScene(
  canvas: HTMLCanvasElement,
  options: { shape: Shape; tone: Tone; origins: [number, number][]; onLost: () => void },
): LiveScene | null {
  // Máy không có tăng tốc đồ hoạ thì trả về null để trang dùng hiệu ứng CSS nhẹ hơn.
  const gl = canvas.getContext("webgl2", { alpha: false, antialias: false, depth: false, failIfMajorPerformanceCaveat: true });
  if (!gl) return null;

  const program = gl.createProgram();
  for (const [type, source] of [
    [gl.VERTEX_SHADER, VERTEX],
    [gl.FRAGMENT_SHADER, FRAGMENT],
  ] as const) {
    const shader = gl.createShader(type);
    if (!shader) return null;
    gl.shaderSource(shader, source);
    gl.compileShader(shader);
    gl.attachShader(program, shader);
  }
  gl.linkProgram(program);
  if (!gl.getProgramParameter(program, gl.LINK_STATUS)) return null;
  gl.useProgram(program);
  gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
  const spot = gl.getAttribLocation(program, "spot");
  gl.enableVertexAttribArray(spot);
  gl.vertexAttribPointer(spot, 2, gl.FLOAT, false, 0, 0);

  const places = new Map<string, WebGLUniformLocation | null>();
  const at = (name: string) => {
    if (!places.has(name)) places.set(name, gl.getUniformLocation(program, name));
    return places.get(name) ?? null;
  };
  gl.uniform1i(at("before"), 0);
  gl.uniform1i(at("after"), 1);
  gl.uniformMatrix3fv(at("tone"), false, toneMatrix(options.tone));
  gl.uniform1f(at("contrast"), options.tone.contrast);
  gl.clearColor(0.09, 0.314, 0.29, 1);
  gl.clear(gl.COLOR_BUFFER_BIT);

  const layers: (Layer | undefined)[] = [];
  const length = options.shape === "arch" ? ARCH_TIME : BLOOM_TIME;
  let wanted = 0;
  let current = -1;
  let previous = -1;
  let clock = 0;
  let shownAt = 0;
  let previousAt = 0;
  let visible = false;
  let held = false;
  let frame = 0;
  let last = 0;
  let quality = 1;
  let slow = 0;
  let width = 0;
  let height = 0;
  let dead = false;
  const target = { x: 0, y: 0 };
  const pointer = { x: 0, y: 0 };

  function begin(index: number) {
    if (index === current || !layers[index]) return;
    previous = current;
    previousAt = shownAt;
    current = index;
    shownAt = clock;
  }

  function cover(layer: Layer): [number, number, number, number] {
    const ratio = width / height;
    const x = Math.min(1, ratio / layer.aspect);
    const y = Math.min(1, layer.aspect / ratio);
    return [x, y, layer.focus[0] * (1 - x), layer.focus[1] * (1 - y)];
  }

  /** Lao vào rồi chậm dần, sau đó vẫn trôi nhẹ. Vận tốc luôn liên tục nên không có nhịp khựng. */
  function move(index: number, age: number, extra = 0): [number, number, number] {
    const side = index % 2 ? 1 : -1;
    const zoom = 1.05 + 0.34 * Math.exp(-3.1 * age) + 0.09 * (1 - Math.exp(-0.13 * age)) + extra;
    const pan = side * (0.03 * Math.exp(-1.6 * age) - 0.02 * (1 - Math.exp(-0.2 * age)));
    return [zoom, pan - pointer.x * 0.014, -pointer.y * 0.012];
  }

  function size() {
    const scale = Math.min(1.5, window.devicePixelRatio || 1) * quality;
    width = Math.max(1, Math.round(canvas.clientWidth * scale));
    height = Math.max(1, Math.round(canvas.clientHeight * scale));
    if (canvas.width !== width || canvas.height !== height) {
      canvas.width = width;
      canvas.height = height;
      gl!.viewport(0, 0, width, height);
    }
  }

  function draw(now: number) {
    frame = 0;
    if (dead) return;
    const step = Math.min(0.05, (now - last) / 1000);
    last = now;
    clock += step;
    // Máy yếu: giảm độ nét khung vẽ để giữ độ trơn.
    slow = step > 0.024 ? slow + 1 : Math.max(0, slow - 0.5);
    if (slow > 24 && quality > 0.5) {
      quality -= 0.25;
      slow = 0;
      size();
    }
    const ease = 1 - Math.exp(-step * 4);
    pointer.x += (target.x - pointer.x) * ease;
    pointer.y += (target.y - pointer.y) * ease;

    if (held) shownAt = clock;
    const layer = layers[current];
    const age = clock - shownAt;
    const part = Math.min(1, age / length);
    if (layer) {
      // Mở đầu êm, giữa nhanh, cuối chậm dần.
      const progress = 1 - Math.pow(1 - part * part * (3 - 2 * part), 1.7);
      gl!.activeTexture(gl!.TEXTURE1);
      gl!.bindTexture(gl!.TEXTURE_2D, layer.texture);
      gl!.uniform4fv(at("coverAfter"), cover(layer));
      gl!.uniform3fv(at("moveAfter"), move(current, age));
      const old = part < 1 ? layers[previous] : undefined;
      gl!.uniform1f(at("hasBefore"), old ? 1 : 0);
      if (old) {
        gl!.activeTexture(gl!.TEXTURE0);
        gl!.bindTexture(gl!.TEXTURE_2D, old.texture);
        gl!.uniform4fv(at("coverBefore"), cover(old));
        gl!.uniform3fv(at("moveBefore"), move(previous, clock - previousAt, 0.16 * part * part));
      }
      gl!.uniform1f(at("ratio"), width / height);
      gl!.uniform1f(at("progress"), progress);
      gl!.uniform1f(at("time"), clock);
      gl!.uniform2fv(at("origin"), options.origins[current] ?? [0.5, 0.5]);
      const open = soft(0.34, 1, part);
      gl!.uniform4f(
        at("arch"),
        0.2 + open * (width / height / 2 + 0.6),
        -0.04 + soft(0, 0.52, part) * 0.86 + open * 0.95,
        options.shape === "arch" && part < 1 ? 1 : 0,
        1 - open,
      );
      gl!.drawArrays(gl!.TRIANGLES, 0, 3);
    }
    queue();
  }

  function queue() {
    if (frame || dead || !visible) return;
    frame = requestAnimationFrame(draw);
  }

  function wake() {
    if (!frame) last = performance.now();
    queue();
  }

  const sizer = new ResizeObserver(() => {
    size();
    wake();
  });
  sizer.observe(canvas);
  size();
  canvas.addEventListener("webglcontextlost", options.onLost);

  return {
    show(index) {
      wanted = index;
      begin(index);
      wake();
    },
    async load(index, image) {
      const style = getComputedStyle(image).objectPosition.split(" ").map((part) => parseFloat(part) / 100);
      // Giải nén ngoài luồng chính để không khựng khi ảnh lớn vừa tải xong.
      const picture = await createImageBitmap(image);
      if (dead) return picture.close();
      const texture = layers[index]?.texture ?? gl.createTexture();
      gl.activeTexture(gl.TEXTURE2);
      gl.bindTexture(gl.TEXTURE_2D, texture);
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, picture);
      gl.generateMipmap(gl.TEXTURE_2D);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.MIRRORED_REPEAT);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.MIRRORED_REPEAT);
      layers[index] = { texture, aspect: picture.width / picture.height, focus: [style[0] ?? 0.5, style[1] ?? 0.5] };
      picture.close();
      if (index === wanted) begin(index);
      wake();
    },
    setVisible(next) {
      visible = next;
      if (next) wake();
    },
    lean(x, y) {
      target.x = x;
      target.y = y;
    },
    setHeld(next) {
      held = next;
      if (held) previous = -1;
      wake();
    },
    destroy() {
      dead = true;
      cancelAnimationFrame(frame);
      sizer.disconnect();
      canvas.removeEventListener("webglcontextlost", options.onLost);
      gl.getExtension("WEBGL_lose_context")?.loseContext();
    },
  };
}
