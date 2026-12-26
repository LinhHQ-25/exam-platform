import assert from "node:assert/strict";
import { test } from "node:test";

import { AlarmFilter, alarmsIn, readDetections, type ModelInfo, type ObjectAlarm, type Seen } from "../src/objectRules.ts";

const info: ModelInfo = {
  name: "thu",
  version: "",
  trained: false,
  input: 416,
  classes: ["person", "phone", "book"],
  thresholds: { person: 0.5, phone: 0.5, book: 0.5 },
  min_area: { person: 0.04, phone: 0.004, book: 0.015 },
  sha256: "",
};
const box = (kind: Seen["kind"], x: number, y: number, w: number, h: number, score = 0.9): Seen => ({ kind, score, x, y, w, h });
const sitter = box("person", 0.2, 0.2, 0.6, 0.8);
const set = (...kinds: ObjectAlarm[]) => new Set(kinds);

test("đọc đầu ra thô, bỏ vật dưới ngưỡng và vật quá nhỏ", () => {
  const scores = Float32Array.from([0.9, 0, 0, 0, 0.7, 0, 0, 0.4, 0, 0, 0.9, 0]);
  const boxes = Float32Array.from([0.5, 0.5, 0.6, 0.8, 0.3, 0.3, 0.1, 0.2, 0.3, 0.3, 0.1, 0.2, 0.3, 0.3, 0.02, 0.02]);
  const seen = readDetections(scores, boxes, info);
  assert.deepEqual(seen.map((item) => item.kind), ["person", "phone"]);
  assert.ok(Math.abs(seen[1].x - 0.25) < 1e-6 && Math.abs(seen[1].y - 0.2) < 1e-6);
});

test("sách đang cầm thì báo, kệ sách sau lưng thì không", () => {
  const held = box("book", 0.35, 0.6, 0.3, 0.2);
  const shelf = box("book", 0.8, 0.05, 0.2, 0.4);
  const aboveHead = box("book", 0.4, 0.0, 0.2, 0.25);
  assert.deepEqual(alarmsIn([sitter, held], false), set("book"));
  assert.deepEqual(alarmsIn([sitter, shelf, aboveHead], false), set());
  assert.deepEqual(alarmsIn([sitter, held], true), set(), "bài cho dùng tài liệu giấy");
});

test("một người bị vẽ hai khung không thành hai người", () => {
  assert.deepEqual(alarmsIn([sitter, box("person", 0.22, 0.22, 0.55, 0.75, 0.6)], false), set());
  assert.deepEqual(alarmsIn([sitter, box("person", 0.02, 0.1, 0.18, 0.5, 0.8)], false), set("multi_face"));
});

test("chỉ báo khi thấy 2 trên 3 lần, và báo lại sau khi vật đã biến mất", () => {
  const filter = new AlarmFilter();
  assert.deepEqual(filter.push(set("phone")), [], "một khung hình lẻ có thể là nhầm");
  assert.deepEqual(filter.push(set()), []);
  assert.deepEqual(filter.push(set("phone")), ["phone"]);
  assert.deepEqual(filter.push(set("phone")), [], "vẫn là chiếc điện thoại đó");
  for (let i = 0; i < 3; i += 1) assert.deepEqual(filter.push(set()), []);
  filter.push(set("phone"));
  assert.deepEqual(filter.push(set("phone")), ["phone"]);
});
