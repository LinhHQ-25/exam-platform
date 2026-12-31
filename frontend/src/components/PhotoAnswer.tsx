import { Camera, ImagePlus, RotateCw, Smartphone, X } from "lucide-react";
import { useCallback, useEffect, useRef, useState, type ChangeEvent, type ReactNode } from "react";

import { errorText } from "../api";
import { useShareOrigin } from "../share";
import { clockText, useTimeLeft } from "../useClock";
import type { PhotoPages } from "../usePhotoPages";
import Button from "./Button";
import Modal from "./Modal";
import { PhotoReader } from "./PhotoViewer";
import QrCode from "./quick/QrCode";

export interface PhoneLink {
  token: string;
  expires_at: string;
  server_time: string;
}

/** Máy cảm ứng thì chụp thẳng được; máy có chuột thì phải nhờ điện thoại, vì webcam chụp giấy rất khó đọc. */
export const isHandheld = () => window.matchMedia("(hover: none) and (pointer: coarse)").matches;

const LIBRARY = "image/jpeg,image/png,image/webp"; // ghi rõ loại thì iPhone tự đổi ảnh HEIC sang JPEG

/** Nút chụp hoặc chọn ảnh có sẵn. `onOpen` báo trước khi máy ảnh hay hộp chọn tệp che trang. */
export function PhotoButtons({
  room,
  camera,
  onFiles,
  onOpen,
  primary,
}: {
  room: number;
  camera: boolean;
  onFiles: (files: File[]) => void;
  onOpen?: () => void;
  /** Nút chính đứng trước, thay cho nút chụp trực tiếp trên máy tính. */
  primary?: ReactNode;
}) {
  const shot = useRef<HTMLInputElement>(null);
  const library = useRef<HTMLInputElement>(null);
  const take = (event: ChangeEvent<HTMLInputElement>) => {
    onFiles([...(event.target.files ?? [])]);
    event.target.value = "";
  };
  const open = (input: HTMLInputElement | null) => {
    onOpen?.();
    input?.click();
  };
  return (
    <div className="photo-buttons">
      {camera ? (
        <button type="button" className="btn btn-primary" disabled={room <= 0} onClick={() => open(shot.current)}>
          <Camera className="ic" aria-hidden="true" /> Chụp bài làm
        </button>
      ) : (
        primary
      )}
      <button type="button" className="btn btn-secondary" disabled={room <= 0} onClick={() => open(library.current)}>
        <ImagePlus className="ic" aria-hidden="true" /> {camera ? "Chọn ảnh có sẵn" : "Chọn ảnh từ máy"}
      </button>
      <input ref={shot} type="file" accept="image/*" capture="environment" hidden onChange={take} />
      <input ref={library} type="file" accept={LIBRARY} multiple hidden onChange={take} />
    </div>
  );
}

/** Các trang đã nộp và đang gửi của một câu. */
export function PhotoList({ pages, questionId }: { pages: PhotoPages; questionId: number }) {
  const [opened, setOpened] = useState<number | null>(null);
  const kept = pages.kept.filter((photo) => photo.question_id === questionId);
  const outgoing = pages.outgoing.filter((photo) => photo.questionId === questionId);
  if (kept.length + outgoing.length === 0) return null;
  return (
    <>
      <ul className="photo-strip">
        {kept.map((photo, index) => (
          <li key={photo.id}>
            <button type="button" className="photo-thumb" onClick={() => setOpened(index)} aria-label={`Xem trang ${index + 1}`}>
              <img src={pages.url(photo.id)} alt="" decoding="async" />
              <span>Trang {index + 1}</span>
            </button>
            <button type="button" className="photo-remove" onClick={() => pages.remove(photo.id)} aria-label={`Xoá trang ${index + 1}`}>
              <X className="ic ic-small" aria-hidden="true" />
            </button>
          </li>
        ))}
        {outgoing.map((photo, index) => (
          <li key={photo.id}>
            <span className={photo.problem ? "photo-thumb is-failed" : "photo-thumb is-sending"}>
              <img src={photo.preview} alt="" />
              {photo.problem ? (
                <button type="button" className="photo-retry" onClick={() => pages.retry(photo.id)}>
                  <RotateCw className="ic ic-small" aria-hidden="true" /> Gửi lại
                </button>
              ) : (
                <span role="status">Đang gửi</span>
              )}
            </span>
            {photo.problem && (
              <button type="button" className="photo-remove" onClick={() => pages.remove(photo.id)} aria-label={`Bỏ trang ${kept.length + index + 1}`}>
                <X className="ic ic-small" aria-hidden="true" />
              </button>
            )}
          </li>
        ))}
      </ul>
      {outgoing.find((photo) => photo.problem) && (
        <p className="field-error" role="alert">
          {outgoing.find((photo) => photo.problem)!.problem}
        </p>
      )}
      <Modal open={opened !== null} wide title="Bài viết tay" onClose={() => setOpened(null)}>
        {opened !== null && <PhotoReader photos={kept} url={pages.url} start={opened} />}
      </Modal>
    </>
  );
}

function PhoneDialog({ pages, questionId, number, link }: { pages: PhotoPages; questionId: number; number: number; link: () => Promise<PhoneLink> }) {
  const origin = useShareOrigin();
  const [ticket, setTicket] = useState<PhoneLink | null>(null);
  const [error, setError] = useState("");
  const left = useTimeLeft(ticket?.expires_at ?? null, ticket?.server_time ?? "");
  const stale = !ticket || (left !== null && left <= 60_000);
  const asking = useRef(false);

  useEffect(() => {
    if (!stale || asking.current) return;
    asking.current = true;
    link()
      .then((next) => {
        setTicket(next);
        setError("");
      })
      .catch((caught) => setError(errorText(caught, "Chưa tạo được mã QR. Đóng rồi mở lại.")))
      .finally(() => (asking.current = false));
  }, [link, stale]);

  const { refresh } = pages;
  useEffect(() => {
    const timer = window.setInterval(() => void refresh(), 2500);
    return () => window.clearInterval(timer);
  }, [refresh]);

  // Mã nằm sau dấu # nên không bị gửi kèm địa chỉ trang và không vào nhật ký của máy chủ.
  const address = ticket ? `${origin}/chup-bai#${ticket.token}` : "";
  const received = pages.kept.filter((photo) => photo.question_id === questionId).length;
  return (
    <div className="phone-dialog">
      <div className="phone-qr">
        {address ? <QrCode text={address} label={`Mã QR để chụp bài câu ${number}`} /> : <span className="spinner" aria-hidden="true" />}
      </div>
      <div>
        <ol className="phone-steps">
          <li>Mở máy ảnh trên điện thoại, đưa vào mã QR rồi bấm đường dẫn hiện ra.</li>
          <li>Chụp từng trang của câu {number}, theo thứ tự.</li>
          <li>Ảnh tự hiện ở đây. Đủ trang thì đóng hộp này để làm tiếp.</li>
        </ol>
        {error && (
          <p className="field-error" role="alert">
            {error}
          </p>
        )}
        <p className="phone-received" role="status">
          {received === 0 ? "Chưa nhận ảnh nào." : `Đã nhận ${received} ảnh.`}
          {left !== null && left > 0 && ` Mã dùng được thêm ${clockText(left)}.`}
        </p>
        <PhotoList pages={pages} questionId={questionId} />
        {/^(127\.|localhost)/.test(new URL(origin).hostname) && (
          <p className="filter-hint">Web đang chạy riêng trên máy này nên điện thoại chưa mở được đường dẫn. Chạy tệp mo-wifi.bat để điện thoại cùng Wi-Fi vào được.</p>
        )}
      </div>
    </div>
  );
}

/** Phần nộp ảnh trong câu tự luận lúc làm bài. */
export default function PhotoAnswer({
  pages,
  questionId,
  number,
  link,
  closeAfter,
  onPhone,
  onCamera,
}: {
  pages: PhotoPages;
  questionId: number;
  number: number;
  link: (questionId: number) => Promise<PhoneLink>;
  /** Bài có giám sát thì hộp mã QR tự đóng sau chừng này mili giây, vì lúc nó mở camera không cảnh báo. */
  closeAfter?: number;
  /** Hộp chụp bằng điện thoại vừa mở hoặc vừa đóng. */
  onPhone: (open: boolean) => void;
  /** Sắp mở máy ảnh hoặc hộp chọn tệp của máy đang làm bài. */
  onCamera: () => void;
}) {
  const [open, setOpen] = useState(false);
  const [handheld] = useState(isHandheld);
  const count = pages.count(questionId);
  const askLink = useCallback(() => link(questionId), [link, questionId]);
  const { refresh } = pages;

  const show = useCallback(
    (next: boolean) => {
      setOpen(next);
      onPhone(next);
      void refresh();
    },
    [onPhone, refresh],
  );

  useEffect(() => {
    if (!open || !closeAfter) return;
    const timer = window.setTimeout(() => show(false), closeAfter);
    return () => window.clearTimeout(timer);
  }, [closeAfter, open, show]);

  // Hết giờ khi hộp còn mở: trang chuyển đi thì camera phải được bật cảnh báo lại.
  const leave = useRef(onPhone);
  leave.current = onPhone;
  const opened = useRef(open);
  opened.current = open;
  useEffect(() => () => {
    if (opened.current) leave.current(false);
  }, []);

  return (
    <section className="photo-answer" aria-label="Ảnh bài viết tay">
      <p className="photo-answer-head">
        <b>Ảnh bài viết tay</b>
        <span>{count === 0 ? `Viết ra giấy rồi chụp lại, nhiều nhất ${pages.limit} ảnh` : `${count}/${pages.limit} ảnh`}</span>
      </p>
      <PhotoList pages={pages} questionId={questionId} />
      <PhotoButtons
        room={pages.limit - count}
        camera={handheld}
        onOpen={onCamera}
        onFiles={(files) => pages.add(questionId, files)}
        primary={
          <button type="button" className="btn btn-secondary" disabled={count >= pages.limit} onClick={() => show(true)}>
            <Smartphone className="ic" aria-hidden="true" /> Chụp bằng điện thoại
          </button>
        }
      />
      {pages.problem && (
        <p className="field-error" role="alert">
          {pages.problem}
        </p>
      )}
      <Modal open={open} wide sticky title="Chụp bài bằng điện thoại" onClose={() => show(false)}>
        <PhoneDialog pages={pages} questionId={questionId} number={number} link={askLink} />
        <div className="form-actions form-actions-end">
          <Button type="button" onClick={() => show(false)}>
            Xong, làm tiếp
          </Button>
        </div>
      </Modal>
    </section>
  );
}
