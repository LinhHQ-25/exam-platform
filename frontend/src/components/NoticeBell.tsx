import { Bell, ChartColumn, ClipboardList, MessageSquareWarning, PenLine, Trophy, UserRoundCheck } from "lucide-react";
import { useEffect, useState, type ReactNode } from "react";
import { Link, useLocation } from "react-router-dom";

import { noticesApi, relative, type Notice } from "../lms";
import Popover from "./Popover";

const ICON: Record<Notice["kind"], ReactNode> = {
  assignment: <ClipboardList className="ic ic-small" />,
  score: <Trophy className="ic ic-small" />,
  appeal: <MessageSquareWarning className="ic ic-small" />,
  review: <PenLine className="ic ic-small" />,
  closed: <ChartColumn className="ic ic-small" />,
  request: <UserRoundCheck className="ic ic-small" />,
};

function readSeen(key: string): number {
  try {
    return Number(localStorage.getItem(key)) || 0;
  } catch {
    return 0;
  }
}

/** Gọi khi bảng thông báo mở, để chấm đỏ trên chuông biến mất. */
function NoticeList({ items, seen, onOpen, onPick }: { items: Notice[] | null; seen: number; onOpen: () => void; onPick: () => void }) {
  // Giữ mốc đã xem của lần mở trước để vẫn phân biệt được mục mới trong khi bảng đang mở.
  const [before] = useState(seen);
  useEffect(onOpen, []); // eslint-disable-line react-hooks/exhaustive-deps
  return (
    <div className="notice-panel">
      <p className="notice-title">Thông báo</p>
      {items === null ? (
        <p className="notice-empty">Chưa tải được thông báo. Thử lại sau.</p>
      ) : items.length === 0 ? (
        <p className="notice-empty">Chưa có thông báo trong 30 ngày gần đây.</p>
      ) : (
        <ul className="notice-list">
          {items.map((item) => (
            <li key={item.id}>
              <Link to={item.to} className={new Date(item.at).getTime() > before ? "notice is-new" : "notice"} onClick={onPick}>
                <span className={`notice-icon notice-${item.kind}`} aria-hidden="true">
                  {ICON[item.kind]}
                </span>
                <span className="notice-text">
                  <b>{item.title}</b>
                  <span>{item.detail}</span>
                </span>
                <time dateTime={item.at}>{relative(item.at, "sau")}</time>
              </Link>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

export default function NoticeBell({ userId }: { userId: number }) {
  const key = `exam_platform_notices_${userId}`;
  const location = useLocation();
  const [items, setItems] = useState<Notice[] | null>(null);
  const [seen, setSeen] = useState(() => readSeen(key));

  useEffect(() => {
    let active = true;
    const load = () =>
      noticesApi
        .list()
        .then((next) => active && setItems(next))
        .catch(() => undefined);
    void load();
    const timer = window.setInterval(load, 60000);
    return () => {
      active = false;
      window.clearInterval(timer);
    };
  }, [userId, location.pathname]);

  const fresh = (items ?? []).filter((item) => new Date(item.at).getTime() > seen).length;

  function markSeen() {
    const now = Date.now();
    setSeen(now);
    try {
      localStorage.setItem(key, String(now));
    } catch {
      // Trình duyệt chặn lưu trữ: chấm báo chỉ tắt trong phiên này.
    }
  }

  return (
    <Popover
      label={fresh ? `Thông báo, ${fresh} mục mới` : "Thông báo"}
      buttonClassName="icon-button notice-button"
      button={
        <>
          <Bell className="ic" aria-hidden="true" />
          {fresh > 0 && (
            <span className="notice-count" aria-hidden="true">
              {fresh > 9 ? "9+" : fresh}
            </span>
          )}
        </>
      }
    >
      {(close) => <NoticeList items={items} seen={seen} onOpen={markSeen} onPick={close} />}
    </Popover>
  );
}
