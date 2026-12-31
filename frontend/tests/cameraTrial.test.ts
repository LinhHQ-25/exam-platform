import assert from "node:assert/strict";
import { test } from "node:test";

import { addCheck, describe, emptyTally, trialText, type Check, type Tally } from "../src/cameraTrial.ts";
import { AlarmFilter, type ObjectAlarm } from "../src/objectRules.ts";

/** Chạy một tình huống với những gì mô hình thấy ở từng lần kiểm tra, qua đúng luật cảnh báo của trang làm bài. */
function play(expect: ObjectAlarm | null, frames: ObjectAlarm[][]): Tally {
  const filter = new AlarmFilter();
  return frames.reduce((tally, kinds, index) => {
    const alarms = new Set(kinds);
    const check: Check = { alarms, raised: filter.push(alarms), second: Math.round(index * 1.5), ms: 200 };
    return addCheck(tally, expect, check);
  }, emptyTally());
}

test("ngồi bình thường: nhầm một lần thì chưa tới mức gửi cảnh báo", () => {
  assert.equal(describe(null, play(null, [[], [], [], []])), "4 lần kiểm tra, không báo nhầm lần nào.");
  assert.equal(describe(null, play(null, [[], ["book"], [], []])), "Báo nhầm 1/4 lần (sách vở), chưa tới mức gửi cảnh báo.");
  assert.equal(describe(null, play(null, [["book"], ["book"], [], []])), "Báo nhầm 2/4 lần (sách vở), giảng viên nhận 1 cảnh báo sai.");
});

test("dùng điện thoại: đếm số lần nhận ra và lúc cảnh báo tới", () => {
  const tally = play("phone", [[], ["phone"], ["phone"], ["phone", "book"]]);
  assert.deepEqual([tally.hits, tally.checks, tally.alarmAfter, tally.wrong], [3, 4, 3, 1]);
  assert.equal(describe("phone", tally), "Nhận ra 3/4 lần (75%), cảnh báo sau 3 giây. Báo nhầm 1/4 lần (sách vở), chưa tới mức gửi cảnh báo.");
  assert.equal(describe("phone", play("phone", [["phone"], [], [], []])), "Nhận ra 1/4 lần (25%), không gửi cảnh báo.");
});

test("bản chữ chỉ ghi những tình huống đã đo", () => {
  const text = trialText({ "binh-thuong": play(null, [[], []]), "dien-thoai": undefined, "sach-vo": play("book", [["book"], ["book"]]) }, "thu", new Date(2026, 11, 31));
  assert.equal(
    text,
    "Đo giám sát trên webcam, 31/12/2026. Mô hình bản thu, mỗi lần nhận diện mất 200 ms.\n" +
      "- Ngồi làm bài bình thường: 2 lần kiểm tra, không báo nhầm lần nào.\n" +
      "- Giở sách vở: Nhận ra 2/2 lần (100%), cảnh báo sau 2 giây.",
  );
});
