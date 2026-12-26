import { useEffect, type RefObject } from "react";

/** Gọi lại mỗi khi cuộn trang (tối đa một lần mỗi khung hình) với vị trí của phần tử trên màn hình. */
export function useScroll(ref: RefObject<HTMLElement | null>, onMove: (box: DOMRect, viewport: number, node: HTMLElement) => void) {
  useEffect(() => {
    const node = ref.current;
    if (!node) return;
    let frame = 0;
    const update = () => {
      frame = 0;
      const box = node.getBoundingClientRect();
      if (box.bottom > -200 && box.top < window.innerHeight + 200) onMove(box, window.innerHeight, node);
    };
    const queue = () => {
      frame ||= requestAnimationFrame(update);
    };
    update();
    window.addEventListener("scroll", queue, { passive: true });
    window.addEventListener("resize", queue);
    return () => {
      cancelAnimationFrame(frame);
      window.removeEventListener("scroll", queue);
      window.removeEventListener("resize", queue);
    };
  }, [ref, onMove]);
}
