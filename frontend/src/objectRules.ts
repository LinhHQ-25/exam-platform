/*
  Luật biến kết quả của mô hình (từng khung hình) thành cảnh báo (theo thời gian).
  Tách riêng khỏi phần camera để kiểm thử được mà không cần trình duyệt.
*/

export type ObjectClass = "person" | "phone" | "book";

export interface Seen {
  kind: ObjectClass;
  score: number;
  /** Toạ độ theo tỉ lệ khung hình, từ 0 đến 1. */
  x: number;
  y: number;
  w: number;
  h: number;
}

/** Nội dung tệp giam-sat.json đi kèm mô hình. */
export interface ModelInfo {
  name: string;
  version: string;
  trained: boolean;
  input: number;
  classes: ObjectClass[];
  thresholds: Record<ObjectClass, number>;
  min_area: Record<ObjectClass, number>;
  sha256: string;
}

export type ObjectAlarm = "phone" | "book" | "multi_face";

/** Lấy những vật vượt ngưỡng từ đầu ra thô: scores [n × số lớp], boxes [n × 4] dạng tâm và kích thước. */
export function readDetections(scores: Float32Array, boxes: Float32Array, info: ModelInfo): Seen[] {
  const found: Seen[] = [];
  const width = info.classes.length;
  for (let row = 0; row < boxes.length / 4; row += 1) {
    const [cx, cy, w, h] = boxes.subarray(row * 4, row * 4 + 4);
    info.classes.forEach((kind, column) => {
      const score = scores[row * width + column];
      // Mức 0,75 giống lúc đo khi huấn luyện: khung mô hình vẽ thường nhỏ hơn vật thật một chút.
      if (score >= info.thresholds[kind] && w * h >= 0.75 * info.min_area[kind]) found.push({ kind, score, x: cx - w / 2, y: cy - h / 2, w, h });
    });
  }
  return found.sort((a, b) => b.score - a.score);
}

function overlap(a: Seen, b: Seen): number {
  const w = Math.min(a.x + a.w, b.x + b.w) - Math.max(a.x, b.x);
  const h = Math.min(a.y + a.h, b.y + b.h) - Math.max(a.y, b.y);
  return w > 0 && h > 0 ? w * h : 0;
}

/** Hai khung cùng lớp chồng gần hết lên nhau là một vật. */
function distinct(items: Seen[]): Seen[] {
  return items.filter((item, index) => !items.slice(0, index).some((other) => overlap(item, other) > 0.6 * Math.min(item.w * item.h, other.w * other.h)));
}

/** Sách đang được cầm hoặc đặt trước mặt; kệ sách phía sau lưng thì không tính. */
function inUse(book: Seen, people: Seen[]): boolean {
  const sitter = [...people].sort((a, b) => b.w * b.h - a.w * a.h)[0];
  if (!sitter) return true;
  const middle = book.y + book.h / 2;
  return overlap(book, sitter) >= 0.25 * book.w * book.h && middle > sitter.y + sitter.h * 0.3;
}

export function alarmsIn(seen: Seen[], openBook: boolean): Set<ObjectAlarm> {
  const people = distinct(seen.filter((item) => item.kind === "person"));
  const alarms = new Set<ObjectAlarm>();
  if (seen.some((item) => item.kind === "phone")) alarms.add("phone");
  if (!openBook && seen.some((item) => item.kind === "book" && inUse(item, people))) alarms.add("book");
  if (people.length > 1) alarms.add("multi_face");
  return alarms;
}

const WINDOW = 3;
const NEEDED = 2;

/** Chỉ báo khi thấy trong 2 trên 3 lần kiểm tra gần nhất, và báo lại khi vật đã biến mất rồi xuất hiện lần nữa. */
export class AlarmFilter {
  private recent: Set<ObjectAlarm>[] = [];
  private active = new Set<ObjectAlarm>();

  push(current: Set<ObjectAlarm>): ObjectAlarm[] {
    this.recent = [...this.recent, current].slice(-WINDOW);
    const fresh: ObjectAlarm[] = [];
    for (const kind of ["phone", "book", "multi_face"] as const) {
      const hits = this.recent.filter((set) => set.has(kind)).length;
      if (hits >= NEEDED && !this.active.has(kind)) {
        this.active.add(kind);
        fresh.push(kind);
      } else if (hits === 0) this.active.delete(kind);
    }
    return fresh;
  }
}
