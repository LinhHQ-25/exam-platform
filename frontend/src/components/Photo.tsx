import { useState } from "react";

import photos from "../data/photos.json";

export type PhotoName = keyof typeof photos;

interface PhotoInfo {
  id: string;
  page: string;
  author: string;
  place: string;
  crop?: string;
  /** Ảnh dùng tràn khung lớn, có thêm bản 2400 điểm ảnh. */
  wide?: boolean;
  w: number;
  h: number;
}

export const PHOTOS = photos as Record<PhotoName, PhotoInfo>;

/** Ảnh trường lớp. Dùng bản lưu trong dự án; nếu chưa tải về thì lấy tạm từ Unsplash. */
export default function Photo({
  name,
  alt,
  sizes = "100vw",
  className,
  eager = false,
}: {
  name: PhotoName;
  alt: string;
  sizes?: string;
  className?: string;
  eager?: boolean;
}) {
  const [remote, setRemote] = useState(false);
  const photo = PHOTOS[name];
  const url = (width: number) =>
    remote
      ? `https://images.unsplash.com/photo-${photo.id}?${photo.crop ? `${photo.crop}&` : ""}w=${width}&q=72&fm=webp`
      : `/anh/truong/${name}-${width}.webp`;
  return (
    <img
      className={className}
      src={url(1600)}
      srcSet={(photo.wide ? [800, 1600, 2400] : [800, 1600]).map((width) => `${url(width)} ${width}w`).join(", ")}
      sizes={sizes}
      width={photo.w}
      height={photo.h}
      alt={alt}
      crossOrigin={remote ? "anonymous" : undefined}
      decoding="async"
      loading={eager ? "eager" : "lazy"}
      fetchPriority={eager ? "high" : undefined}
      onError={remote ? undefined : () => setRemote(true)}
    />
  );
}

/** Danh sách nguồn ảnh, đặt gọn ở chân trang. */
export function PhotoSources() {
  return (
    <details className="photo-sources">
      <summary>Nguồn ảnh</summary>
      <ul>
        {Object.values(PHOTOS).map((photo) => (
          <li key={photo.id}>
            {photo.place},{" "}
            <a href={`https://unsplash.com/photos/${photo.page}`} target="_blank" rel="noreferrer">
              {photo.author}
            </a>
          </li>
        ))}
      </ul>
    </details>
  );
}
