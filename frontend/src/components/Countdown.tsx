import { useEffect, useState } from "react";

import { useReducedMotion } from "../useReducedMotion";

const START = 14 * 60 + 59;

export default function Countdown() {
  const reduced = useReducedMotion();
  const [seconds, setSeconds] = useState(START);

  useEffect(() => {
    if (reduced) return;
    const timer = window.setInterval(() => setSeconds((value) => (value <= 0 ? START : value - 1)), 1000);
    return () => window.clearInterval(timer);
  }, [reduced]);

  const minutes = String(Math.floor(seconds / 60)).padStart(2, "0");
  const rest = String(seconds % 60).padStart(2, "0");
  return (
    <span className="countdown" aria-hidden="true">
      <span className="countdown-dot" />
      Còn {minutes}:{rest}
    </span>
  );
}
