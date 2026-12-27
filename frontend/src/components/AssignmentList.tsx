import { ChevronDown, ChevronRight } from "lucide-react";
import { Link } from "react-router-dom";

import { points, relative, shortDateTime, type Assignment } from "../lms";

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

/** Cùng một đề giao cho nhiều lớp thì là một việc, không phải nhiều dòng giống hệt nhau. */
export interface AssignmentGroup {
  key: string;
  title: string;
  items: Assignment[];
}

export function groupByExam(items: Assignment[]): AssignmentGroup[] {
  const groups = new Map<string, AssignmentGroup>();
  for (const item of items) {
    const key = `${item.exam_id}|${item.title}|${item.state}`;
    const group = groups.get(key);
    if (group) group.items.push(item);
    else groups.set(key, { key, title: item.title, items: [item] });
  }
  return [...groups.values()];
}

const total = (items: Assignment[], key: "submitted_count" | "student_count" | "pending_review") => items.reduce((sum, item) => sum + (item[key] ?? 0), 0);

function groupTime(items: Assignment[]): string {
  const [first] = items;
  if (items.length === 1) return timeLine(first);
  if (first.state === "upcoming") return `Mở sớm nhất ${shortDateTime(items.map((item) => item.opens_at).sort()[0])}`;
  if (first.state === "open") return `Đóng sớm nhất ${shortDateTime(items.map((item) => item.closes_at).sort()[0])}`;
  return `Đã đóng ${shortDateTime(items.map((item) => item.closes_at).sort().at(-1)!)}`;
}

function Progress({ items }: { items: Assignment[] }) {
  if (items[0].state === "upcoming") return <span className="work-progress" />;
  const [done, all] = [total(items, "submitted_count"), total(items, "student_count")];
  return (
    <span className="work-progress">
      <span className="work-track" aria-hidden="true">
        <span style={{ width: `${all ? (done / all) * 100 : 0}%` }} />
      </span>
      <span>
        <b>{done}</b>/{all} đã nộp
      </span>
    </span>
  );
}

function Side({ items }: { items: Assignment[] }) {
  const pending = total(items, "pending_review");
  return <span className="work-side">{pending > 0 && items[0].state !== "upcoming" ? <b className="work-flag">{pending} câu chờ duyệt</b> : groupTime(items)}</span>;
}

function TeacherList({ items, hideClass, expanded }: { items: Assignment[]; hideClass: boolean; expanded: boolean }) {
  const groups = groupByExam(items);
  return (
    <ul className="work-list">
      {groups.map((group) => {
        const [first] = group.items;
        const many = group.items.length > 1;
        const text = (
          <span className="work-text">
            <b>{group.title}</b>
            <span>{hideClass ? `${first.duration_minutes} phút, ${first.question_count} câu` : `${first.course_name ? `${first.course_name}, ` : ""}${many ? `${group.items.length} lớp` : `lớp ${first.class_name}`}`}</span>
          </span>
        );
        return (
          <li key={group.key}>
            {many ? (
              <details open={expanded && groups.length <= 2}>
                <summary className="work-row">
                  {text}
                  <Progress items={group.items} />
                  <Side items={group.items} />
                  <ChevronDown className="ic work-arrow" aria-hidden="true" />
                </summary>
                <ul className="work-classes">
                  {group.items.map((item) => (
                    <li key={item.id}>
                      <Link to={`/bai-giao/${item.id}`} className="work-row">
                        <span className="work-text">
                          <b>{item.class_name}</b>
                        </span>
                        <Progress items={[item]} />
                        <Side items={[item]} />
                        <ChevronRight className="ic work-arrow" aria-hidden="true" />
                      </Link>
                    </li>
                  ))}
                </ul>
              </details>
            ) : (
              <Link to={`/bai-giao/${first.id}`} className="work-row">
                {text}
                <Progress items={group.items} />
                <Side items={group.items} />
                <ChevronRight className="ic work-arrow" aria-hidden="true" />
              </Link>
            )}
          </li>
        );
      })}
    </ul>
  );
}

function StudentSide({ item }: { item: Assignment }) {
  if (item.my_score !== null) return <b className="work-score">{points(item.my_score)}</b>;
  if (item.my_status === "submitted") return <>Chờ công bố điểm</>;
  if (item.my_status === "missed") return <>Không nộp bài</>;
  if (item.state !== "open") return <>{timeLine(item)}</>;
  const urgent = new Date(item.closes_at).getTime() - Date.now() < 6 * 3600 * 1000;
  return (
    <>
      <span className={urgent ? "work-left is-urgent" : "work-left"}>{relative(item.closes_at, "Còn")}</span>
      <span className="btn btn-primary">{item.my_status === "in_progress" ? "Làm tiếp" : "Làm bài"}</span>
    </>
  );
}

function StudentList({ items, hideClass }: { items: Assignment[]; hideClass: boolean }) {
  return (
    <ul className="work-list">
      {items.map((item) => (
        <li key={item.id}>
          <Link to={`/bai-tap/${item.id}`} className="work-row work-row-student">
            <span className="work-text">
              <b>{item.title}</b>
              <span>
                {hideClass ? "" : `Lớp ${item.class_name}, `}
                {item.duration_minutes} phút, {item.question_count} câu
              </span>
            </span>
            <span className="work-side">
              <StudentSide item={item} />
            </span>
          </Link>
        </li>
      ))}
    </ul>
  );
}

interface Props {
  items: Assignment[];
  teacher: boolean;
  hideClass?: boolean;
  /** Mở sẵn từng lớp khi danh sách ngắn. */
  expanded?: boolean;
}

/** Danh sách bài giao dùng chung cho trang lớp, trang tổng quan và trang bài giao. */
export default function AssignmentList({ items, teacher, hideClass = false, expanded = false }: Props) {
  return teacher ? <TeacherList items={items} hideClass={hideClass} expanded={expanded} /> : <StudentList items={items} hideClass={hideClass} />;
}
