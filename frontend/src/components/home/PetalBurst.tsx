import { useEffect, useRef } from "react";

import { useReducedMotion } from "../../useReducedMotion";

const COLORS = ["#d9432f", "#e85c3f", "#c93526", "#f07a55"];
const random = (min: number, max: number) => min + Math.random() * (max - min);

/** Cánh phượng tung lên một lần khi làm bài tốt. */
export default function PetalBurst() {
  const reduced = useReducedMotion();
  const ref = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const canvas = ref.current;
    const ctx = canvas?.getContext("2d");
    if (!canvas || !ctx || reduced) return;
    const ratio = Math.min(2, window.devicePixelRatio || 1);
    const width = canvas.clientWidth;
    const height = canvas.clientHeight;
    canvas.width = width * ratio;
    canvas.height = height * ratio;
    ctx.setTransform(ratio, 0, 0, ratio, 0, 0);

    let petals = Array.from({ length: 46 }, () => ({
      x: width * random(0.3, 0.7),
      y: height * 0.75,
      vx: random(-190, 190),
      vy: random(-430, -210),
      size: random(7, 14),
      spin: random(-1.4, 1.4),
      turn: random(0, Math.PI * 2),
      flip: random(0, Math.PI * 2),
      sway: random(0.6, 1.5),
      color: COLORS[Math.floor(Math.random() * COLORS.length)],
    }));
    let last = performance.now();
    let frame = 0;

    const draw = (now: number) => {
      const dt = Math.min(0.05, (now - last) / 1000);
      last = now;
      ctx.clearRect(0, 0, width, height);
      for (const petal of petals) {
        petal.vy = Math.min(120, petal.vy + 340 * dt);
        petal.vx *= 0.985;
        petal.flip += petal.sway * 2.2 * dt;
        petal.turn += petal.spin * dt;
        petal.x += (petal.vx + Math.sin(petal.flip) * 26) * dt;
        petal.y += petal.vy * dt;
        const { size } = petal;
        ctx.save();
        ctx.translate(petal.x, petal.y);
        ctx.rotate(petal.turn);
        ctx.scale(1, 0.35 + 0.65 * Math.abs(Math.cos(petal.flip)));
        ctx.fillStyle = petal.color;
        ctx.globalAlpha = 0.92;
        ctx.beginPath();
        ctx.moveTo(-size, 0);
        ctx.bezierCurveTo(-size * 0.3, -size * 0.35, size * 0.2, -size, size * 0.8, -size * 0.55);
        ctx.bezierCurveTo(size * 1.15, -size * 0.2, size * 1.15, size * 0.2, size * 0.8, size * 0.55);
        ctx.bezierCurveTo(size * 0.2, size, -size * 0.3, size * 0.35, -size, 0);
        ctx.fill();
        ctx.restore();
      }
      petals = petals.filter((petal) => petal.y < height + 20);
      if (petals.length) frame = requestAnimationFrame(draw);
      else ctx.clearRect(0, 0, width, height);
    };
    frame = requestAnimationFrame(draw);
    return () => cancelAnimationFrame(frame);
  }, [reduced]);

  return <canvas ref={ref} className="petal-burst" aria-hidden="true" />;
}
