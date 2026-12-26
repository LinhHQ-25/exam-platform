import { useEffect, useState, type RefObject } from "react";

/** Phần tử có đang nằm trong màn hình không. Hoạt ảnh ngoài màn hình được dừng lại cho nhẹ máy. */
export function useOnScreen(ref: RefObject<Element | null>, share = 0.05): boolean {
  const [seen, setSeen] = useState(false);
  useEffect(() => {
    const node = ref.current;
    if (!node) return;
    const observer = new IntersectionObserver(([entry]) => setSeen(entry.isIntersecting), { threshold: share });
    observer.observe(node);
    return () => observer.disconnect();
  }, [ref, share]);
  return seen;
}

/**
 * `seen`: còn thấy một phần, hoạt ảnh được phép chạy. `entered`: đã đi tới hẳn phần này, bắt đầu màn mở đầu.
 * Ra khỏi màn hình rồi quay lại thì màn mở đầu chạy lại.
 */
export function useEntrance(ref: RefObject<Element | null>, share = 0.35) {
  const seen = useOnScreen(ref);
  const near = useOnScreen(ref, share);
  const [entered, setEntered] = useState(false);
  if (near && !entered) setEntered(true);
  if (!near && !seen && entered) setEntered(false);
  return { seen, near, entered };
}
