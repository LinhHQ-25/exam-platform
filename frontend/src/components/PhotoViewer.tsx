import { Maximize2, RotateCw, ZoomIn, ZoomOut } from "lucide-react";
import { useEffect, useRef, useState, type CSSProperties } from "react";

import type { AnswerPhoto } from "../lms";
import Modal from "./Modal";

const ZOOMS = [1, 1.5, 2, 3];

/** Ảnh xoay bằng CSS nên khung chứa phải tự đổi chiều, nếu không ảnh xoay ngang sẽ đè lên phần bên dưới. */
function paperStyle(photo: AnswerPhoto, turn: number, zoom: number): { box: CSSProperties; image: CSSProperties } {
  const ratio = photo.width / photo.height;
  const lying = turn % 2 === 1;
  return {
    box: { width: `${zoom * 100}%`, aspectRatio: String(lying ? 1 / ratio : ratio) },
    image: { width: lying ? `${ratio * 100}%` : "100%", transform: `translate(-50%, -50%) rotate(${turn * 90}deg)` },
  };
}

/** Đọc bài viết tay: xem từng trang, phóng to, kéo để di chuyển và xoay ảnh chụp ngược. */
export function PhotoReader({ photos, url, start = 0 }: { photos: AnswerPhoto[]; url: (photoId: string) => string; start?: number }) {
  const [index, setIndex] = useState(start);
  const [zoom, setZoom] = useState(0);
  const [turns, setTurns] = useState<Record<string, number>>({});
  const frame = useRef<HTMLDivElement>(null);
  const grip = useRef<{ x: number; y: number; left: number; top: number } | null>(null);
  const at = Math.min(index, photos.length - 1);
  const photo = photos[at];

  useEffect(() => {
    // Có ngoặc nhọn vì scrollTo ở trình duyệt mới trả về Promise, React sẽ tưởng đó là hàm dọn dẹp.
    frame.current?.scrollTo({ top: 0, left: 0 });
  }, [at]);
  if (!photo) return null;
  const { box, image } = paperStyle(photo, turns[photo.id] ?? 0, ZOOMS[zoom]);

  function go(step: number) {
    setIndex(Math.min(photos.length - 1, Math.max(0, at + step)));
  }

  return (
    <div className="photo-reader">
      <div className="photo-bar">
        <div className="photo-tabs" role="group" aria-label="Trang bài viết tay">
          {photos.map((item, position) => (
            <button key={item.id} type="button" aria-pressed={position === at} onClick={() => setIndex(position)}>
              {photos.length > 6 ? position + 1 : `Trang ${position + 1}`}
            </button>
          ))}
        </div>
        <div className="photo-tools">
          <button type="button" className="icon-button" aria-label="Thu nhỏ" disabled={zoom === 0} onClick={() => setZoom(zoom - 1)}>
            <ZoomOut className="ic" aria-hidden="true" />
          </button>
          <button type="button" className="icon-button" aria-label="Phóng to" disabled={zoom === ZOOMS.length - 1} onClick={() => setZoom(zoom + 1)}>
            <ZoomIn className="ic" aria-hidden="true" />
          </button>
          <button
            type="button"
            className="icon-button"
            aria-label="Xoay ảnh"
            onClick={() => setTurns((current) => ({ ...current, [photo.id]: ((current[photo.id] ?? 0) + 1) % 4 }))}
          >
            <RotateCw className="ic" aria-hidden="true" />
          </button>
        </div>
      </div>
      <div
        ref={frame}
        className={zoom > 0 ? "photo-frame is-zoomed" : "photo-frame"}
        tabIndex={0}
        role="group"
        aria-label={`Trang ${at + 1} trên ${photos.length}. Dùng phím mũi tên trái, phải để đổi trang.`}
        onKeyDown={(event) => {
          if (event.key !== "ArrowLeft" && event.key !== "ArrowRight") return;
          event.preventDefault();
          go(event.key === "ArrowRight" ? 1 : -1);
        }}
        onPointerDown={(event) => {
          if (event.pointerType !== "mouse" || event.button !== 0) return; // màn hình cảm ứng đã tự cuộn được
          const { scrollLeft, scrollTop } = event.currentTarget;
          grip.current = { x: event.clientX, y: event.clientY, left: scrollLeft, top: scrollTop };
          event.currentTarget.setPointerCapture(event.pointerId);
        }}
        onPointerMove={(event) => {
          if (!grip.current) return;
          event.currentTarget.scrollTo(grip.current.left - (event.clientX - grip.current.x), grip.current.top - (event.clientY - grip.current.y));
        }}
        onPointerUp={() => (grip.current = null)}
        onPointerCancel={() => (grip.current = null)}
      >
        <div className="photo-paper" style={box}>
          <img key={photo.id} src={url(photo.id)} style={image} alt={`Trang ${at + 1} của bài viết tay`} draggable={false} decoding="async" />
        </div>
      </div>
    </div>
  );
}

/** Dãy ảnh nhỏ, bấm vào thì mở trang đó ra đọc. */
export function PhotoStrip({ photos, url }: { photos: AnswerPhoto[]; url: (photoId: string) => string }) {
  const [opened, setOpened] = useState<number | null>(null);
  return (
    <>
      <ul className="photo-strip">
        {photos.map((photo, index) => (
          <li key={photo.id}>
            <button type="button" className="photo-thumb" onClick={() => setOpened(index)} aria-label={`Xem trang ${index + 1}`}>
              <img src={url(photo.id)} alt="" decoding="async" loading="lazy" />
              <span>Trang {index + 1}</span>
              <Maximize2 className="ic ic-small" aria-hidden="true" />
            </button>
          </li>
        ))}
      </ul>
      <Modal open={opened !== null} wide title="Bài viết tay" onClose={() => setOpened(null)}>
        {opened !== null && <PhotoReader photos={photos} url={url} start={opened} />}
      </Modal>
    </>
  );
}
