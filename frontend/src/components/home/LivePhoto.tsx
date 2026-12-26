import { useEffect, useLayoutEffect, useRef, useState } from "react";

import { useReducedMotion } from "../../useReducedMotion";
import Photo, { type PhotoName } from "../Photo";
import { createLiveScene, type LiveScene, type Shape, type Tone } from "./photoScene";

export interface Shot {
  name: PhotoName;
  alt: string;
  /** Điểm ảnh bắt đầu nở ra, tính theo tỉ lệ khung hình. */
  from: [number, number];
}

const TONE: Tone = { hue: 0, saturate: 0.84, contrast: 0.97 };

/**
 * Ảnh nền sống động cho các tấm bảng trên trang chủ.
 * Máy không có card đồ hoạ thì vẫn chuyển ảnh bằng CSS; người dùng tắt chuyển động thì chỉ thấy ảnh tĩnh.
 */
export default function LivePhoto({
  shots,
  active = 0,
  visible,
  entered = true,
  shape = "bloom",
  tone = TONE,
  eager = false,
}: {
  shots: Shot[];
  active?: number;
  visible: boolean;
  /** Người xem đã đi tới phần này chưa; chưa tới thì ảnh đầu tiên chưa mở. */
  entered?: boolean;
  shape?: Shape;
  tone?: Tone;
  eager?: boolean;
}) {
  const reduced = useReducedMotion();
  const ref = useRef<HTMLDivElement>(null);
  const scene = useRef<LiveScene | null>(null);
  const [live, setLive] = useState(false);

  useLayoutEffect(() => {
    const node = ref.current;
    if (!node || reduced) return;
    const canvas = document.createElement("canvas");
    canvas.setAttribute("aria-hidden", "true");
    node.append(canvas);
    const stop = () => {
      scene.current?.destroy();
      scene.current = null;
      canvas.remove();
      setLive(false);
    };
    const made = createLiveScene(canvas, { shape, tone, origins: shots.map((shot) => shot.from), onLost: stop });
    if (!made) {
      canvas.remove();
      return;
    }
    scene.current = made;
    setLive(true);

    const removers = [...node.querySelectorAll("img")].map((image, index) => {
      const load = () => void made.load(index, image).catch(stop);
      if (image.complete && image.naturalWidth) load();
      image.addEventListener("load", load);
      return () => image.removeEventListener("load", load);
    });

    const section = node.closest("section");
    const lean = (event: PointerEvent) => {
      if (event.pointerType !== "mouse" || !section) return;
      const box = section.getBoundingClientRect();
      made.lean((event.clientX - box.left) / box.width - 0.5, (event.clientY - box.top) / box.height - 0.5);
    };
    section?.addEventListener("pointermove", lean, { passive: true });
    return () => {
      removers.forEach((remove) => remove());
      section?.removeEventListener("pointermove", lean);
      stop();
    };
    // Danh sách ảnh là hằng số của từng phần nên chỉ dựng cảnh một lần.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [reduced]);

  useEffect(() => scene.current?.show(active), [active, live]);
  useEffect(() => scene.current?.setHeld(!entered), [entered, live]);
  useEffect(() => scene.current?.setVisible(visible), [visible, live]);

  return (
    <div ref={ref} className={`live-photo live-${shape}${live ? " is-live" : ""}`}>
      {shots.map((shot, index) => (
        <div key={shot.name} className={index === active ? "live-shot is-active" : "live-shot"} aria-hidden={index !== active}>
          <Photo name={shot.name} alt={index === active ? shot.alt : ""} eager={eager} />
        </div>
      ))}
    </div>
  );
}
