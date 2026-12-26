import assert from "node:assert/strict";
import { test } from "node:test";

import { parseExam, PASTE_EXAMPLE } from "../src/quickParse.ts";

test("ví dụ mẫu trong ô dán đề", () => {
  const [first, second, third] = parseExam(PASTE_EXAMPLE);
  assert.deepEqual([first.options, first.answers], [["Huế", "Hà Nội", "Đà Nẵng", "Cần Thơ"], [2]]);
  assert.deepEqual([second.text, second.options, second.answers], ["Số nào là số nguyên tố?", ["4", "6", "7", "9"], [3]]);
  assert.deepEqual([third.kind, third.accepts, third.explanation], ["short", ["2,5"], "5 : 2 = 2,5"]);
});

test("đánh số 1. 2. và bảng đáp án cuối đề", () => {
  const list = parseExam(`TRƯỜNG THCS MẪU
ĐỀ KIỂM TRA 15 PHÚT

1. Cho hàm số y = 2x. Giá trị tại x = 3 là
A. 5     B. 6
C. 8     D. 9
2) Năm 2. là năm nào?
A) Một
B) Hai

BẢNG ĐÁP ÁN
1-B   2.A`);
  assert.equal(list.length, 2);
  assert.deepEqual(list.map((item) => item.answers), [[2], [1]]);
  assert.deepEqual(list[0].options, ["5", "6", "8", "9"]);
  assert.equal(list[1].text, "Năm 2. là năm nào?");
});

test("bảng đáp án hai hàng", () => {
  const list = parseExam("Câu 1: a?\nA. x\nB. y\nCâu 2: b?\nA. x\nB. y\nĐáp án\n1  2\nB  A");
  assert.deepEqual(list.map((item) => item.answers), [[2], [1]]);
});

test("nhiều đáp án, chữ thường, dấu sao ở cuối", () => {
  const [one, two, three] = parseExam(`Câu 1. Số chẵn?
a) 1
b) 2 *
c) 3
d) 4*
Câu 2. Chọn hai số lẻ
A. 1
B. 2
C. 3
Đáp án: A, C
Câu 3. Chọn câu đúng
A. sai
B. đúng (đúng)`);
  assert.deepEqual([one.kind, one.options, one.answers], ["multiple", ["1", "2", "3", "4"], [2, 4]]);
  assert.deepEqual([two.kind, two.answers], ["multiple", [1, 3]]);
  assert.deepEqual([three.options, three.answers], [["sai", "đúng"], [2]]);
});

test("câu hỏi và phương án dài nhiều dòng", () => {
  const [item] = parseExam(`Câu 5: Đọc đoạn thơ sau
rồi trả lời câu hỏi.
A. Phương án thứ nhất
viết tiếp ở dòng sau
B. Phương án thứ hai`);
  assert.equal(item.text, "Đọc đoạn thơ sau\nrồi trả lời câu hỏi.");
  assert.deepEqual(item.options, ["Phương án thứ nhất viết tiếp ở dòng sau", "Phương án thứ hai"]);
});

test("chữ A. trong câu hỏi không bị nhầm là phương án", () => {
  const [item] = parseExam("Câu 1. Đường thẳng d đi qua điểm A. Khi đó d có tính chất gì?\nA. Một\nB. Hai");
  assert.equal(item.text, "Đường thẳng d đi qua điểm A. Khi đó d có tính chất gì?");
  assert.deepEqual(item.options, ["Một", "Hai"]);
});

test("đề nhiều phần, số câu đếm lại từ đầu", () => {
  const list = parseExam("PHẦN I. Trắc nghiệm\nCâu 1. a?\nA. 1\nB. 2\nPHẦN II. Trả lời ngắn\nCâu 1. b?\nĐáp án: 12 hoặc 12,0");
  assert.deepEqual(list.map((item) => item.kind), ["single", "short"]);
  assert.deepEqual(list[1].accepts, ["12", "12,0"]);
});

test("không đánh số câu thì tách theo dòng trống", () => {
  const list = parseExam("Thủ đô nước Pháp?\n*A. Paris\nB. Rome\n\nThủ đô nước Ý?\nA. Paris\n*B. Rome");
  assert.deepEqual(list.map((item) => [item.text, item.answers]), [["Thủ đô nước Pháp?", [1]], ["Thủ đô nước Ý?", [2]]]);
});

test("nội dung trống", () => {
  assert.deepEqual(parseExam("  \n\n"), []);
});

test("hình trong tệp Word đi theo đúng câu và đúng phương án", () => {
  const [a, b, c] = ["a", "b", "c"].map((letter) => letter.repeat(32));
  const [first, second] = parseExam(
    `Câu 1. Quan sát đồ thị [[hinh:${a}]] rồi chọn hàm số.\nA. $y = x^2$\n*B. $y = \\frac{1}{x}$\nCâu 2. Hình nào là hình vuông?\nA. [[hinh:${b}]]\n*B. [[hinh:${c}]]`,
  );
  assert.equal(first.text, "Quan sát đồ thị rồi chọn hàm số.");
  assert.deepEqual(first.images, [a]);
  assert.deepEqual(first.options, ["$y = x^2$", "$y = \\frac{1}{x}$"]);
  assert.deepEqual(second.options, ["Hình 1", "Hình 2"]);
  assert.deepEqual([second.images, second.answers], [[b, c], [2]]);
});
