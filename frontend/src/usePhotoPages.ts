import { useCallback, useEffect, useMemo, useRef, useState } from "react";

import { ApiError, errorText } from "./api";
import type { AnswerPhoto } from "./lms";
import { redraw } from "./pictures";

const LONGEST = 2000; // đủ nét để đọc chữ viết tay trên khổ A4, mỗi trang còn vài trăm KB
const QUALITY = 0.82;

/** Nơi nhận ảnh: bài làm đang đăng nhập, hoặc đường dẫn mở trên điện thoại. */
export interface PhotoTarget {
  limit: number;
  url: (photoId: string) => string;
  list: () => Promise<AnswerPhoto[]>;
  add: (questionId: number, photoId: string, photo: Blob) => Promise<AnswerPhoto>;
  remove: (photoId: string) => Promise<unknown>;
}

export interface OutgoingPhoto {
  id: string;
  questionId: number;
  preview: string;
  /** Trống khi đang gửi. */
  problem: string;
}

export interface PhotoPages {
  limit: number;
  kept: AnswerPhoto[];
  outgoing: OutgoingPhoto[];
  problem: string;
  url: (photoId: string) => string;
  count: (questionId: number) => number;
  add: (questionId: number, files: File[]) => void;
  retry: (photoId: string) => void;
  remove: (photoId: string) => void;
  refresh: () => Promise<void>;
  /** Chờ các ảnh đang gửi xong, nhưng không quá `ms`. Dùng trước khi nộp bài. */
  settle: (ms: number) => Promise<void>;
}

/** 128 bit ngẫu nhiên. Không dùng crypto.randomUUID vì hàm đó không có khi mở web qua http trong mạng Wi-Fi. */
const newId = () => [...crypto.getRandomValues(new Uint8Array(16))].map((byte) => byte.toString(16).padStart(2, "0")).join("");

export function usePhotoPages(target: PhotoTarget | undefined, initial: AnswerPhoto[]): PhotoPages | null {
  const [kept, setKept] = useState(initial);
  const [outgoing, setOutgoing] = useState<OutgoingPhoto[]>([]);
  const [problem, setProblem] = useState("");
  const files = useRef(new Map<string, { questionId: number; file: Blob; ready: boolean }>());
  const previews = useRef(new Map<string, string>());
  const queue = useRef<Promise<void>>(Promise.resolve());
  const removed = useRef(new Set<string>());
  const live = useRef({ kept, outgoing });
  live.current = { kept, outgoing };

  useEffect(() => {
    const made = previews.current;
    return () => made.forEach((address) => URL.revokeObjectURL(address));
  }, []);

  useEffect(() => {
    function warn(event: BeforeUnloadEvent) {
      if (live.current.outgoing.some((photo) => !photo.problem)) event.preventDefault();
    }
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, []);

  const send = useCallback(
    async (id: string) => {
      const item = files.current.get(id);
      if (!target || !item) return;
      const patch = (text: string) => setOutgoing((current) => current.map((photo) => (photo.id === id ? { ...photo, problem: text } : photo)));
      patch("");
      try {
        if (!item.ready) {
          item.file = await redraw(item.file, LONGEST, QUALITY);
          item.ready = true;
        }
        const saved = await target.add(item.questionId, id, item.file);
        files.current.delete(id);
        setKept((current) => (current.some((photo) => photo.id === id) ? current : [...current, saved]));
        setOutgoing((current) => current.filter((photo) => photo.id !== id));
      } catch (caught) {
        patch(caught instanceof ApiError || !(caught instanceof Error) ? errorText(caught, "Chưa gửi được ảnh.") : caught.message);
      }
    },
    [target],
  );

  /** Gửi lần lượt từng ảnh, để thứ tự trang trên máy chủ đúng thứ tự chụp và mạng yếu không phải tải nhiều ảnh cùng lúc. */
  const enqueue = useCallback(
    (id: string) => {
      queue.current = queue.current.then(() => send(id));
    },
    [send],
  );

  const count = useCallback(
    (questionId: number) => kept.filter((photo) => photo.question_id === questionId).length + outgoing.filter((photo) => photo.questionId === questionId).length,
    [kept, outgoing],
  );

  const add = useCallback(
    (questionId: number, chosen: File[]) => {
      if (!target) return;
      const used = live.current.kept.filter((photo) => photo.question_id === questionId).length + live.current.outgoing.filter((photo) => photo.questionId === questionId).length;
      const room = Math.max(0, target.limit - used);
      setProblem(chosen.length > room ? `Mỗi câu nộp nhiều nhất ${target.limit} ảnh.` : "");
      const fresh = chosen.slice(0, room).map((file) => {
        const id = newId();
        const preview = URL.createObjectURL(file);
        files.current.set(id, { questionId, file, ready: false });
        previews.current.set(id, preview);
        return { id, questionId, preview, problem: "" };
      });
      setOutgoing((current) => [...current, ...fresh]);
      fresh.forEach((photo) => enqueue(photo.id));
    },
    [enqueue, target],
  );

  const remove = useCallback(
    (id: string) => {
      if (files.current.has(id)) {
        files.current.delete(id);
        setOutgoing((current) => current.filter((photo) => photo.id !== id));
      }
      const photo = live.current.kept.find((item) => item.id === id);
      if (!target || !photo) return;
      setProblem("");
      removed.current.add(id);
      setKept((current) => current.filter((item) => item.id !== id));
      target.remove(id).catch((caught) => {
        removed.current.delete(id);
        setKept((current) => [...current, photo]);
        setProblem(errorText(caught, "Chưa xoá được ảnh. Thử lại."));
      });
    },
    [target],
  );

  const refresh = useCallback(async () => {
    if (!target) return;
    try {
      const found = await target.list();
      setKept(found.filter((photo) => !removed.current.has(photo.id)));
      setOutgoing((current) => current.filter((photo) => !found.some((item) => item.id === photo.id)));
    } catch {
      // Lần hỏi sau sẽ thử lại.
    }
  }, [target]);

  const settle = useCallback(
    (ms: number) => Promise.race([queue.current, new Promise<void>((resolve) => window.setTimeout(resolve, ms))]),
    [],
  );

  const url = useCallback((id: string) => previews.current.get(id) ?? target?.url(id) ?? "", [target]);
  const limit = target?.limit ?? 0;
  return useMemo(
    () => (target ? { limit, kept, outgoing, problem, url, count, add, retry: enqueue, remove, refresh, settle } : null),
    [add, count, enqueue, kept, limit, outgoing, problem, refresh, remove, settle, target, url],
  );
}
