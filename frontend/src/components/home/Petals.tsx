import { useEffect, useRef } from "react";

import { useReducedMotion } from "../../useReducedMotion";

interface Petal {
  x: number;
  y: number;
  vx: number;
  vy: number;
  size: number;
  spin: number;
  turn: number;
  flip: number;
  sway: number;
  color: string;
}

const COLORS = ["#d9432f", "#e85c3f", "#c93526", "#f07a55"];
const random = (min: number, max: number) => min + Math.random() * (max - min);

/**
 * Cánh phượng: hoa của sân trường Việt Nam vào mùa thi.
 * `drift` rơi nhẹ liên tục, `burst` tung lên một lần khi làm bài tốt.
 */
export default function Petals({ mode = "drift" }: { mode?: "drift" | "burst" }) {
  const reduced = useReducedMotion();
  const ref = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const canvas = ref.current;
    const ctx = canvas?.getContext("2d");
    if (!canvas || !ctx || reduced) return;
    let width = 0;
    let height = 0;
    let frame = 0;
    let visible = true;
    let last = performance.now();
    let gust = 0;

    const resize = () => {
      const ratio = Math.min(2, window.devicePixelRatio || 1);
      width = canvas.clientWidth;
      height = canvas.clientHeight;
      canvas.width = width * ratio;
      canvas.height = height * ratio;
      ctx.setTransform(ratio, 0, 0, ratio, 0, 0);
    };
    resize();

    const make = (first: boolean): Petal => {
      const burst = mode === "burst";
      return {
        x: burst ? width * random(0.3, 0.7) : random(-0.1, 1) * width,
        y: burst ? height * 0.75 : first ? random(-0.2, 1) * height : random(-0.2, -0.04) * height,
        vx: burst ? random(-190, 190) : random(8, 34),
        vy: burst ? random(-430, -210) : random(26, 58),
        size: random(7, 14),
        spin: random(-1.4, 1.4),
        turn: random(0, Math.PI * 2),
        flip: random(0, Math.PI * 2),
        sway: random(0.6, 1.5),
        color: COLORS[Math.floor(Math.random() * COLORS.length)],
      };
    };
    let petals = Array.from({ length: mode === "burst" ? 46 : width < 700 ? 12 : 24 }, () => make(true));

    const draw = (now: number) => {
      const dt = Math.min(0.05, (now - last) / 1000);
      last = now;
      gust *= 0.97;
      ctx.clearRect(0, 0, width, height);
      petals = petals.flatMap((petal) => {
        if (mode === "burst") {
          petal.vy += 340 * dt;
          petal.vx *= 0.985;
          if (petal.vy > 120) petal.vy = 120;
        }
        petal.flip += petal.sway * 2.2 * dt;
        petal.turn += petal.spin * dt;
        petal.x += (petal.vx + Math.sin(petal.flip) * 26 + gust) * dt;
        petal.y += petal.vy * dt;
        if (petal.y > height + 20 || petal.x > width + 60 || petal.x < -160) return mode === "burst" ? [] : [make(false)];
        ctx.save();
        ctx.translate(petal.x, petal.y);
        ctx.rotate(petal.turn);
        ctx.scale(1, 0.35 + 0.65 * Math.abs(Math.cos(petal.flip)));
        ctx.fillStyle = petal.color;
        ctx.globalAlpha = 0.92;
        ctx.beginPath();
        // Cánh phượng: cuống hẹp, đầu cánh tròn xoè.
        ctx.moveTo(-petal.size, 0);
        ctx.bezierCurveTo(-petal.size * 0.3, -petal.size * 0.35, petal.size * 0.2, -petal.size, petal.size * 0.8, -petal.size * 0.55);
        ctx.bezierCurveTo(petal.size * 1.15, -petal.size * 0.2, petal.size * 1.15, petal.size * 0.2, petal.size * 0.8, petal.size * 0.55);
        ctx.bezierCurveTo(petal.size * 0.2, petal.size, -petal.size * 0.3, petal.size * 0.35, -petal.size, 0);
        ctx.fill();
        ctx.restore();
        return [petal];
      });
      frame = visible && petals.length ? requestAnimationFrame(draw) : 0;
      if (!petals.length) ctx.clearRect(0, 0, width, height);
    };
    frame = requestAnimationFrame(draw);

    // Cuộn trang tạo gió làm cánh hoa tạt ngang.
    let lastScroll = window.scrollY;
    const onScroll = () => {
      gust = Math.max(-260, Math.min(260, gust + (window.scrollY - lastScroll) * 1.4));
      lastScroll = window.scrollY;
    };
    window.addEventListener("scroll", onScroll, { passive: true });
    const observer = new IntersectionObserver(([entry]) => {
      visible = entry.isIntersecting;
      if (visible && !frame && petals.length) {
        last = performance.now();
        frame = requestAnimationFrame(draw);
      }
    });
    observer.observe(canvas);
    const sizer = new ResizeObserver(resize);
    sizer.observe(canvas);
    return () => {
      cancelAnimationFrame(frame);
      window.removeEventListener("scroll", onScroll);
      observer.disconnect();
      sizer.disconnect();
    };
  }, [mode, reduced]);

  return <canvas ref={ref} className="petals" aria-hidden="true" />;
}
