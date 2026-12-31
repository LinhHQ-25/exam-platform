import { Camera } from "lucide-react";
import { useState, type ReactNode, type RefObject } from "react";

import type { ObjectClass, Seen } from "../objectRules";

const SEEN_LABEL: Record<ObjectClass, string> = { person: "Người", phone: "Điện thoại", book: "Sách vở" };

/** Hình từ camera, lật như soi gương, kèm khung quanh những vật mô hình nhận ra. */
export default function CameraView({
  videoRef,
  on,
  seen,
  children,
}: {
  videoRef: RefObject<HTMLVideoElement | null>;
  on: boolean;
  seen: Seen[];
  children?: ReactNode;
}) {
  const [ratio, setRatio] = useState(4 / 3);
  return (
    <div className="camera-frame" style={{ aspectRatio: ratio }}>
      <video
        ref={videoRef}
        onLoadedMetadata={(event) => setRatio(event.currentTarget.videoWidth / event.currentTarget.videoHeight || 4 / 3)}
        playsInline
        muted
        aria-label="Hình từ camera của bạn"
      />
      {seen.map((item, index) => (
        // Hình lật ngang nên khung cũng lật theo.
        <span
          key={index}
          className={`camera-box camera-box-${item.kind}`}
          style={{ left: `${(1 - item.x - item.w) * 100}%`, top: `${item.y * 100}%`, width: `${item.w * 100}%`, height: `${item.h * 100}%` }}
        >
          <b>{SEEN_LABEL[item.kind]}</b>
        </span>
      ))}
      {!on && (
        <span className="camera-placeholder">
          <Camera className="ic" aria-hidden="true" />
        </span>
      )}
      {children}
    </div>
  );
}
