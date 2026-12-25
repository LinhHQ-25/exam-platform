import { useEffect, useState } from "react";

import { useReveal } from "../useReveal";

export default function CountUp({ value, duration = 1200 }: { value: number; duration?: number }) {
  const { ref, visible } = useReveal<HTMLSpanElement>(0.5);
  const [shown, setShown] = useState(0);

  useEffect(() => {
    if (!visible) return;
    let frame = 0;
    const start = performance.now();
    const tick = (now: number) => {
      const progress = Math.min(1, (now - start) / duration);
      setShown(Math.round(value * (1 - Math.pow(1 - progress, 3))));
      if (progress < 1) frame = requestAnimationFrame(tick);
    };
    frame = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(frame);
  }, [visible, value, duration]);

  return (
    <span ref={ref} aria-label={String(value)}>
      {visible ? shown : 0}
    </span>
  );
}
