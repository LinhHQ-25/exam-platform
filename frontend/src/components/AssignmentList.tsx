import { Camera, Clock } from "lucide-react";
import { Link } from "react-router-dom";

import { points, relative, shortDateTime, type Assignment } from "../lms";
import { BubbleMeter } from "./Bubbles";

export function stateBadge(item: Assignment): { label: string; tone: string } {
  if (item.my_status === "submitted") return { label: "Đã nộp", tone: "done" };
  if (item.my_status === "in_progress") return { label: "Đang làm dở", tone: "warn" };
  if (item.my_status === "missed") return { label: "Quá hạn", tone: "muted" };
  if (item.state === "upcoming") return { label: "Sắp mở", tone: "info" };
  if (item.state === "open") return { label: "Đang mở", tone: "open" };
  return { label: "Đã đóng", tone: "muted" };
}

export function timeLine(item: Assignment): string {
  if (item.state === "upcoming") return `Mở lúc ${shortDateTime(item.opens_at)}`;
  if (item.state === "open") return `Đóng lúc ${shortDateTime(item.closes_at)}`;
  return `Đã đóng ${shortDateTime(item.closes_at)}`;
}

function timeChip(item: Assignment): { text: string; urgent: boolean } {
  if (item.state === "upcoming") return { text: relative(item.opens_at, "mở sau"), urgent: false };
  if (item.state === "open") {
    const urgent = new Date(item.closes_at).getTime() - Date.now() < 6 * 3600 * 1000;
    return { text: relative(item.closes_at, "còn"), urgent };
  }
  return { text: "đã đóng", urgent: false };
}

// Danh sách bài giao dùng chung cho trang lớp, trang tổng quan và trang bài giao.
export default function AssignmentList({
  items,
  teacher,
  hideClass = false,
}: {
  items: Assignment[];
  teacher: boolean;
  hideClass?: boolean;
}) {
  return (
    <ul className="assign-list">
      {items.map((item) => {
        const badge = stateBadge(item);
        const chip = timeChip(item);
        const to = teacher ? `/bai-giao/${item.id}` : `/bai-tap/${item.id}`;
        const done = item.submitted_count ?? 0;
        const total = item.student_count ?? 0;
        return (
          <li key={item.id} className={`assign-row assign-${badge.tone}`}>
            <Link to={to} className="assign-main">
              <span className="assign-title">{item.title}</span>
              <span className="assign-meta">
                <span className={`status-pill status-${badge.tone}`}>{badge.label}</span>
                {!hideClass && <span className="assign-class">{item.class_name}</span>}
                <span>
                  <Clock className="ic ic-small" aria-hidden="true" /> {item.duration_minutes} phút, {item.question_count} câu
                </span>
                {item.proctoring && (
                  <span>
                    <Camera className="ic ic-small" aria-hidden="true" /> Giám sát
                  </span>
                )}
              </span>
            </Link>
            {teacher ? (
              <div className="assign-progress" title={`${done}/${total} đã nộp`}>
                <span className="assign-progress-text">
                  <b>{done}</b>/{total} đã nộp
                  {item.pending_review ? <em className="assign-pending">{item.pending_review} chờ duyệt</em> : null}
                </span>
                <BubbleMeter value={done} total={total} max={20} label={`${done}/${total} đã nộp`} />
              </div>
            ) : (
              <div className="assign-progress">
                {item.my_score !== null ? (
                  <span className="assign-score">{points(item.my_score)}</span>
                ) : item.my_status === "submitted" ? (
                  <span className="assign-progress-text">Chờ công bố điểm</span>
                ) : null}
              </div>
            )}
            <div className="assign-side">
              <span className={chip.urgent ? "time-chip is-urgent" : "time-chip"}>{chip.text}</span>
              <span className="assign-time">{timeLine(item)}</span>
            </div>
          </li>
        );
      })}
    </ul>
  );
}
