import { ImagePlus, X } from "lucide-react";
import { useRef, useState } from "react";

import { ApiError } from "../api";
import { MAX_PICTURES, pictureUrl, uploadPicture } from "../pictures";
import Button from "./Button";

/** Gửi các ảnh lên rồi thêm vào câu hỏi. Dùng chung cho nút chọn tệp và cho việc dán ảnh vào ô nội dung. */
export function usePictures(images: string[], onChange: (images: string[]) => void) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const latest = useRef(images);
  latest.current = images;

  async function add(files: File[]) {
    if (files.length === 0) return;
    const room = MAX_PICTURES - latest.current.length;
    setError(files.length > room ? `Mỗi câu có nhiều nhất ${MAX_PICTURES} hình.` : "");
    setBusy(true);
    for (const file of files.slice(0, Math.max(0, room))) {
      try {
        const id = await uploadPicture(file);
        if (!latest.current.includes(id)) onChange([...latest.current, id]);
      } catch (caught) {
        setError(caught instanceof ApiError || caught instanceof Error ? caught.message : "Chưa gửi được hình. Thử lại.");
      }
    }
    setBusy(false);
  }

  return { busy, error, add };
}

export default function PicturePicker({
  images,
  onChange,
  pictures,
}: {
  images: string[];
  onChange: (images: string[]) => void;
  pictures: ReturnType<typeof usePictures>;
}) {
  const fileRef = useRef<HTMLInputElement>(null);
  return (
    <div className="picture-picker">
      {images.length > 0 && (
        <ul>
          {images.map((id, index) => (
            <li key={id}>
              <img src={pictureUrl(id)} alt={`Hình ${index + 1}`} />
              {images.length > 1 && <span>Hình {index + 1}</span>}
              <button type="button" className="icon-button" aria-label={`Bỏ hình ${index + 1}`} onClick={() => onChange(images.filter((other) => other !== id))}>
                <X className="ic" aria-hidden="true" />
              </button>
            </li>
          ))}
        </ul>
      )}
      {images.length < MAX_PICTURES && (
        <>
          <input
            ref={fileRef}
            type="file"
            accept="image/png,image/jpeg,image/webp"
            multiple
            hidden
            onChange={(event) => {
              void pictures.add([...(event.target.files ?? [])]);
              event.target.value = "";
            }}
          />
          <Button type="button" variant="secondary" className="btn-small" loading={pictures.busy} onClick={() => fileRef.current?.click()}>
            <ImagePlus className="ic" aria-hidden="true" /> Thêm hình
          </Button>
        </>
      )}
      {pictures.error && (
        <p className="field-error" role="alert">
          {pictures.error}
        </p>
      )}
    </div>
  );
}
