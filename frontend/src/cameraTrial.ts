/*
  Đo thử giám sát trên máy thật: trong từng tình huống, đếm số lần mô hình nhận ra đúng và số lần báo nhầm.
  Tách khỏi phần camera để kiểm thử được mà không cần trình duyệt.
*/
import type { ObjectAlarm } from "./objectRules";

export interface Situation {
  key: string;
  title: string;
  todo: string;
  /** Điều hệ thống phải nhận ra; null là không được báo gì. */
  expect: ObjectAlarm | null;
}

export const SITUATIONS: Situation[] = [
  { key: "binh-thuong", title: "Ngồi làm bài bình thường", todo: "Nhìn màn hình, gõ phím, chống cằm, uống nước.", expect: null },
  { key: "dien-thoai", title: "Dùng điện thoại", todo: "Cầm trước ngực, đưa ngang mặt, để sát mép bàn. Đổi tư thế vài lần.", expect: "phone" },
  { key: "sach-vo", title: "Giở sách vở", todo: "Cầm sách hoặc vở trước mặt, lật vài trang.", expect: "book" },
  { key: "hai-nguoi", title: "Có người ngồi cạnh", todo: "Nhờ một người ngồi cạnh hoặc đứng sau lưng. Không có ai thì bỏ qua.", expect: "multi_face" },
];

const NAME: Record<ObjectAlarm, string> = { phone: "điện thoại", book: "sách vở", multi_face: "có người khác" };

export interface Tally {
  checks: number;
  /** Số lần nhận ra đúng điều cần nhận. */
  hits: number;
  /** Số lần thấy một thứ không có thật. */
  wrong: number;
  wrongKinds: ObjectAlarm[];
  /** Giây thứ mấy thì giảng viên nhận được cảnh báo đúng. */
  alarmAfter: number | null;
  /** Số cảnh báo sai mà giảng viên sẽ nhận. */
  falseAlarms: number;
  ms: number;
}

export const emptyTally = (): Tally => ({ checks: 0, hits: 0, wrong: 0, wrongKinds: [], alarmAfter: null, falseAlarms: 0, ms: 0 });

export interface Check {
  /** Những gì thấy trong lần kiểm tra này. */
  alarms: Set<ObjectAlarm>;
  /** Những cảnh báo vừa phát ra, sau luật 2 trên 3 lần. */
  raised: ObjectAlarm[];
  second: number;
  ms: number;
}

export function addCheck(tally: Tally, expect: ObjectAlarm | null, check: Check): Tally {
  const others = [...check.alarms].filter((kind) => kind !== expect);
  const hit = expect !== null && check.alarms.has(expect);
  const raised = expect !== null && check.raised.includes(expect);
  return {
    checks: tally.checks + 1,
    hits: tally.hits + Number(hit),
    wrong: tally.wrong + Number(others.length > 0),
    wrongKinds: [...new Set([...tally.wrongKinds, ...others])],
    alarmAfter: tally.alarmAfter ?? (raised ? check.second : null),
    falseAlarms: tally.falseAlarms + check.raised.filter((kind) => kind !== expect).length,
    ms: tally.ms + check.ms,
  };
}

export function describe(expect: ObjectAlarm | null, tally: Tally): string {
  const { checks, hits, wrong, wrongKinds, alarmAfter, falseAlarms } = tally;
  if (!checks) return "Chưa có lần kiểm tra nào.";
  const kinds = wrongKinds.map((kind) => NAME[kind]).join(", ");
  const sent = falseAlarms ? `giảng viên nhận ${falseAlarms} cảnh báo sai` : "chưa tới mức gửi cảnh báo";
  const mistake = wrong ? `Báo nhầm ${wrong}/${checks} lần (${kinds}), ${sent}.` : "Không báo nhầm lần nào.";
  if (expect === null) return wrong ? mistake : `${checks} lần kiểm tra, không báo nhầm lần nào.`;
  const alarm = alarmAfter === null ? "không gửi cảnh báo" : `cảnh báo sau ${alarmAfter} giây`;
  return `Nhận ra ${hits}/${checks} lần (${Math.round((100 * hits) / checks)}%), ${alarm}.${wrong ? ` ${mistake}` : ""}`;
}

/** Bản chữ để dán vào báo cáo. */
export function trialText(tallies: Record<string, Tally | undefined>, version: string, day: Date): string {
  const done = SITUATIONS.filter((item) => tallies[item.key]?.checks);
  const all = done.map((item) => tallies[item.key]!);
  const checks = all.reduce((sum, tally) => sum + tally.checks, 0);
  const ms = Math.round(all.reduce((sum, tally) => sum + tally.ms, 0) / Math.max(1, checks));
  return [
    `Đo giám sát trên webcam, ${day.toLocaleDateString("vi-VN")}. Mô hình bản ${version}, mỗi lần nhận diện mất ${ms} ms.`,
    ...done.map((item) => `- ${item.title}: ${describe(item.expect, tallies[item.key]!)}`),
  ].join("\n");
}
