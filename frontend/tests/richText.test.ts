import assert from "node:assert/strict";
import { test } from "node:test";

import { hasMath, splitMath, withoutMath } from "../src/richText.ts";

test("tách công thức ra khỏi chữ", () => {
  assert.deepEqual(splitMath("Giải $x^2=4$ và $$\\frac{a}{b}$$ nhé"), [
    { kind: "text", text: "Giải " },
    { kind: "math", text: "x^2=4", block: false, raw: "$x^2=4$" },
    { kind: "text", text: " và " },
    { kind: "math", text: "\\frac{a}{b}", block: true, raw: "$$\\frac{a}{b}$$" },
    { kind: "text", text: " nhé" },
  ]);
  assert.ok(hasMath("Cho \\(a+b\\)") && hasMath("\\[x\\]") && hasMath("giá trị $5\\$$ đó"));
});

test("dấu đô la trong chữ thường và trong mã chương trình không phải công thức", () => {
  for (const text of ["Giá 5$ và 10$", "Từ $5 tới $10", "$x = $_GET['a'];", "echo $a; echo $b;", "$HOME/bin:$PATH", "Tỉ giá $5/$10", "Chỉ có một $"])
    assert.equal(hasMath(text), false, text);
});

test("bản chữ thuần đọc được trong danh sách", () => {
  assert.equal(withoutMath("Tính $\\frac{a+b}{2}$ khi $\\alpha \\le 5$"), "Tính a+b/2 khi α≤5");
});
