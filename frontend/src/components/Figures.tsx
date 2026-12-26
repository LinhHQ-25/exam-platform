import { useState } from "react";

import { pictureUrl } from "../pictures";
import Modal from "./Modal";

/** Hình của câu hỏi. Bấm vào để xem lớn, vì trên điện thoại hình thường bị thu nhỏ. */
export default function Figures({ images, label = "câu hỏi" }: { images: string[] | undefined; label?: string }) {
  const [zoom, setZoom] = useState<number | null>(null);
  if (!images?.length) return null;
  const name = (index: number) => (images.length > 1 ? `Hình ${index + 1}` : "Hình");
  return (
    <div className={images.length > 1 ? "figures is-many" : "figures"}>
      {images.map((id, index) => (
        <figure key={id}>
          <button type="button" onClick={() => setZoom(index)} aria-label={`Xem lớn ${name(index).toLowerCase()} của ${label}`}>
            <img src={pictureUrl(id)} alt={`${name(index)} của ${label}`} decoding="async" />
          </button>
          {images.length > 1 && <figcaption>{name(index)}</figcaption>}
        </figure>
      ))}
      <Modal open={zoom !== null} title={zoom !== null ? name(zoom) : ""} wide onClose={() => setZoom(null)}>
        {zoom !== null && <img className="figure-large" src={pictureUrl(images[zoom])} alt={`${name(zoom)} của ${label}, bản lớn`} />}
      </Modal>
    </div>
  );
}
