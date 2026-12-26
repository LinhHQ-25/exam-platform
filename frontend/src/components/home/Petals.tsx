import { useEffect, useRef } from "react";

import { useReducedMotion } from "../../useReducedMotion";

const COLORS = [
  ["#a8261b", "#e5492f"],
  ["#b8301f", "#f2673f"],
  ["#981f1a", "#d63a2b"],
  ["#c4431f", "#f98a5a"],
];
const random = (min: number, max: number) => min + Math.random() * (max - min);

/** Vẽ sẵn một cánh phượng: cuống hẹp, đầu cánh tròn xoè, sẫm ở cuống và có gân mờ. */
function sprite([dark, light]: string[]): HTMLCanvasElement {
  const canvas = document.createElement("canvas");
  canvas.width = 96;
  canvas.height = 84;
  const ctx = canvas.getContext("2d");
  if (!ctx) return canvas;
  const shade = ctx.createLinearGradient(4, 0, 92, 0);
  shade.addColorStop(0, dark);
  shade.addColorStop(0.6, light);
  shade.addColorStop(1, light);
  ctx.fillStyle = shade;
  ctx.beginPath();
  ctx.moveTo(3, 42);
  ctx.bezierCurveTo(30, 30, 48, 2, 76, 16);
  ctx.bezierCurveTo(97, 30, 97, 54, 76, 68);
  ctx.bezierCurveTo(48, 82, 30, 54, 3, 42);
  ctx.fill();
  ctx.strokeStyle = "rgb(255 226 190 / 0.32)";
  ctx.lineWidth = 2;
  for (const bend of [-15, 0, 15]) {
    ctx.beginPath();
    ctx.moveTo(14, 42);
    ctx.quadraticCurveTo(44, 42 + bend * 0.7, 74, 42 + bend);
    ctx.stroke();
  }
  return canvas;
}

/**
 * Cánh phượng bay theo gió: hoa của sân trường Việt Nam vào mùa thi.
 * Gió tự nổi từng cơn, cánh ở gần to và bay nhanh hơn cánh ở xa.
 */
export default function Petals({ count = 26, visible }: { count?: number; visible: boolean }) {
  const reduced = useReducedMotion();
  const ref = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const canvas = ref.current;
    const ctx = canvas?.getContext("2d");
    if (!canvas || !ctx || reduced || !visible) return;
    const sprites = COLORS.map(sprite);
    const ratio = Math.min(1.5, window.devicePixelRatio || 1);
    let width = 0;
    let height = 0;
    const resize = () => {
      width = canvas.clientWidth;
      height = canvas.clientHeight;
      canvas.width = width * ratio;
      canvas.height = height * ratio;
    };
    resize();
    const sizer = new ResizeObserver(resize);
    sizer.observe(canvas);

    const total = width < 700 ? Math.round(count * 0.55) : count;
    const petals = Array.from({ length: total }, (_, index) => {
      const near = (index + 0.5) / total;
      return {
        x: random(-0.1, 1.05) * width,
        y: random(-0.1, 1.05) * height,
        near,
        size: 13 + near * near * 27,
        fall: random(40, 62) * (0.6 + near),
        turn: random(0, 6.3),
        spin: random(0.5, 1.5) * (Math.random() < 0.5 ? -1 : 1),
        flip: random(0, 6.3),
        beat: random(1.5, 2.7),
        art: sprites[index % sprites.length],
      };
    });

    let clock = random(0, 4);
    let last = performance.now();
    let frame = 0;
    const draw = (now: number) => {
      const step = Math.min(0.05, (now - last) / 1000);
      last = now;
      clock += step;
      ctx.setTransform(1, 0, 0, 1, 0, 0);
      ctx.clearRect(0, 0, canvas.width, canvas.height);
      for (const petal of petals) {
        // Cơn gió quét từ trái sang phải nên cánh bên trái bay trước.
        const phase = clock * 1.05 - (petal.x / width) * 1.3;
        const gust = Math.pow(Math.max(0, Math.sin(phase + 0.7 * Math.sin(clock * 0.37))), 5);
        const wind = (34 + gust * 330) * (0.45 + petal.near);
        petal.flip += petal.beat * (1 + gust * 1.6) * step;
        petal.turn += petal.spin * (1 + gust * 2.2) * step;
        petal.x += (wind + Math.sin(petal.flip) * 30) * step;
        petal.y += (petal.fall * (1 - gust * 0.75) + Math.cos(petal.flip * 0.8) * 16) * step;
        if (petal.y > height + 40 || petal.x > width + 60) {
          const top = Math.random() < 0.55;
          petal.x = top ? random(-0.15, 0.8) * width : -50;
          petal.y = top ? -40 : random(-0.1, 0.7) * height;
        }
        const cos = Math.cos(petal.turn);
        const sin = Math.sin(petal.turn);
        const long = (petal.size / 96) * ratio;
        const thin = long * (0.42 + 0.58 * Math.abs(Math.cos(petal.flip)));
        ctx.setTransform(cos * long, sin * long, -sin * thin, cos * thin, petal.x * ratio, petal.y * ratio);
        ctx.globalAlpha = 0.6 + 0.4 * petal.near;
        ctx.drawImage(petal.art, -48, -42);
      }
      frame = requestAnimationFrame(draw);
    };
    frame = requestAnimationFrame(draw);
    return () => {
      cancelAnimationFrame(frame);
      sizer.disconnect();
    };
  }, [count, reduced, visible]);

  return <canvas ref={ref} className="petals" aria-hidden="true" />;
}
