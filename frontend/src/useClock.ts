import { useCallback, useEffect, useRef, useState } from "react";

/**
 * Giờ của máy chủ, tính từ mốc máy chủ gửi về cộng với thời gian đã trôi qua. Đếm bằng performance.now() chứ không bằng
 * đồng hồ hệ thống, nên ai chỉnh giờ máy giữa chừng cũng không làm bài bị nộp sớm. Trang làm bài hỏi lại máy chủ định kỳ
 * và mỗi khi được mở lên lại, đủ để bù cho lúc máy ngủ.
 */
export function useServerClock(serverTime: string): () => number {
  const start = useRef({ server: 0, ticks: 0, from: "" });
  if (start.current.from !== serverTime) start.current = { server: new Date(serverTime).getTime(), ticks: performance.now(), from: serverTime };
  return useCallback(() => start.current.server + performance.now() - start.current.ticks, []);
}

/** Số mili giây còn lại tới một mốc, tính theo giờ máy chủ để máy lệch giờ vẫn đúng. */
export function useTimeLeft(until: string | null, serverTime: string): number | null {
  const [offset, setOffset] = useState(() => new Date(serverTime).getTime() - Date.now());
  useEffect(() => setOffset(new Date(serverTime).getTime() - Date.now()), [serverTime]);
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    if (!until) return;
    const timer = window.setInterval(() => setNow(Date.now()), 250);
    return () => window.clearInterval(timer);
  }, [until]);
  return until ? new Date(until).getTime() - (now + offset) : null;
}

export function clockText(ms: number): string {
  const total = Math.max(0, Math.ceil(ms / 1000));
  const hours = Math.floor(total / 3600);
  const rest = `${String(Math.floor((total % 3600) / 60)).padStart(2, "0")}:${String(total % 60).padStart(2, "0")}`;
  return hours ? `${hours}:${rest}` : rest;
}
