// Đọc đề trắc nghiệm người dạy dán vào thành từng câu. Chấp nhận các cách trình bày quen dùng trong tệp Word:
// "Câu 1.", "1)", phương án xuống dòng hoặc nằm chung một dòng, đáp án đánh dấu *, dòng "Đáp án: B", hoặc bảng đáp án cuối đề.

export interface ParsedQuestion {
  kind: "single" | "multiple" | "short";
  text: string;
  /** Khoá các hình đọc từ tệp Word, hiện dưới câu hỏi theo đúng thứ tự. */
  images: string[];
  options: string[];
  /** Số thứ tự phương án đúng, từ 1. */
  answers: number[];
  /** Các đáp án chấp nhận của câu trả lời ngắn. */
  accepts: string[];
  explanation: string;
}

interface Draft {
  number: number;
  text: string[];
  options: string[];
  answers: Set<number>;
  accepts: string[];
  explanation: string[];
  /** Dòng tiếp theo không có nhãn thì nối vào đây. */
  tail: "text" | "option" | "explanation";
}

const LETTERS = "ABCDEFGH";
const TITLED = /^\s*(?:câu|bài|question)\s*(?:hỏi\s*)?(?:số\s*)?(\d{1,3})\s*[.:)\-–]?\s*(.*)$/iu;
const NUMBERED = /^\s*(\d{1,3})\s*[.)]\s*(.*)$/u;
const SECTION = /^\s*(?:phần|part|section)\s+(?:[IVX]+|\d+|[A-D])\b/iu;
const ANSWER = /^\s*(?:đáp\s*án(?:\s*đúng)?|đ\/?a|answer|key)\s*[:：]\s*(.+)$/iu;
const EXPLAIN = /^\s*(?:lời\s*giải(?:\s*chi\s*tiết)?|giải\s*thích|hướng\s*dẫn(?:\s*giải)?|explanation)\s*[:：.]?\s*(.*)$/iu;
const LABEL = /(^|\s)(\*?)\s*([A-H])\s*(\*?)\s*[.)]\s*/gu;
const LOWER_LABEL = /^(\s*)(\*?)\s*([a-h])\s*(\*?)\s*[.)]\s+/u;
const KEY_ITEM = /(?:câu\s*)?(\d{1,3})\s*[.\-–:)]?\s*([A-H](?:\s*[,&]\s*[A-H])*)(?![\p{L}\d])/giu;

// Máy chủ đánh dấu chỗ có hình trong tệp Word bằng [[hinh:khoá]].
const PICTURE = /\s*\[\[hinh:([0-9a-f]{32})\]\]\s*/g;

const clean = (text: string) => text.replace(/\s+/gu, " ").trim();
const lettersOf = (text: string) => [...text.toUpperCase().matchAll(/[A-H]/g)].map((match) => LETTERS.indexOf(match[0]) + 1);

/** Dòng chỉ gồm các cặp "số - chữ cái", ví dụ "1B 2C 3A" hay "1. B; 2. C". */
function keyRow(line: string): [number, number[]][] {
  const found = [...line.matchAll(KEY_ITEM)].map((match): [number, number[]] => [Number(match[1]), lettersOf(match[2])]);
  const rest = line.replace(KEY_ITEM, "").replace(/[\s;,|.\-–]/gu, "");
  return found.length >= 2 && rest === "" ? found : [];
}

/** Tách bảng đáp án ra khỏi phần câu hỏi. */
function takeKey(lines: string[]): { body: string[]; key: Map<number, number[]> } {
  const key = new Map<number, number[]>();
  const body: string[] = [];
  for (let index = 0; index < lines.length; index += 1) {
    const line = lines[index];
    const row = keyRow(line);
    if (row.length) {
      for (const [number, answers] of row) key.set(number, answers);
      continue;
    }
    // Bảng hai hàng trong Word: hàng số câu, hàng ngay dưới là chữ cái.
    const numbers = line.trim().split(/\s+/);
    const letters = (lines[index + 1] ?? "").trim().split(/\s+/);
    if (numbers.length >= 2 && numbers.length === letters.length && numbers.every((item) => /^\d{1,3}$/.test(item)) && letters.every((item) => /^[A-H]$/i.test(item))) {
      numbers.forEach((item, at) => key.set(Number(item), lettersOf(letters[at])));
      index += 1;
      continue;
    }
    body.push(line);
  }
  return { body, key };
}

function addOptions(draft: Draft, line: string): boolean {
  const labels: { from: number; to: number; starred: boolean }[] = [];
  let expected = draft.options.length;
  for (const match of line.matchAll(LABEL)) {
    if (LETTERS.indexOf(match[3]) !== expected) continue;
    labels.push({ from: match.index, to: match.index + match[0].length, starred: Boolean(match[2] || match[4]) });
    expected += 1;
  }
  if (labels.length === 0) {
    const lower = line.match(LOWER_LABEL);
    if (lower && LETTERS.indexOf(lower[3].toUpperCase()) === draft.options.length)
      labels.push({ from: 0, to: lower[0].length, starred: Boolean(lower[2] || lower[4]) });
  }
  if (labels.length === 0) return false;
  const lead = line.slice(0, labels[0].from).trim();
  if (lead) {
    // Chữ đứng trước "A." là phần cuối của câu hỏi. Chỉ tin khi cùng dòng còn có "B.", vì "điểm A. Khi đó" cũng có dạng này.
    if (draft.options.length > 0 || labels.length < 2) return false;
    draft.text.push(lead);
  }
  labels.forEach((label, index) => {
    let content = clean(line.slice(label.to, labels[index + 1]?.from ?? line.length));
    let right = label.starred;
    const marked = content.match(/^(.*?)\s*(?:\*|\((?:đúng|đ|correct)\))$/iu);
    if (marked) {
      content = marked[1];
      right = true;
    }
    draft.options.push(content);
    if (right) draft.answers.add(draft.options.length);
  });
  draft.tail = "option";
  return true;
}

/** Lấy hình ra khỏi chữ. Phương án có hình thì ghi "Hình 2" để người làm biết nhìn hình nào. */
function takePictures(text: string, images: string[], named: boolean): string {
  return text
    .replace(PICTURE, (_, id: string) => {
      if (!images.includes(id)) images.push(id);
      return named ? ` Hình ${images.indexOf(id) + 1} ` : " ";
    })
    .replace(/ {2,}/g, " ")
    .trim();
}

function finish(draft: Draft, key: Map<number, number[]>): ParsedQuestion | null {
  const images: string[] = [];
  const text = draft.text.map((line) => takePictures(clean(line), images, false)).filter(Boolean).join("\n");
  const options = draft.options.map((option) => takePictures(option, images, true));
  if (!text && options.length === 0 && images.length === 0) return null;
  const choice = options.length > 0;
  const answers = [...(draft.answers.size ? draft.answers : (key.get(draft.number) ?? []))].filter((at) => at <= options.length).sort();
  return {
    kind: !choice ? "short" : answers.length > 1 ? "multiple" : "single",
    text: text || (images.length ? "Quan sát hình và trả lời." : "(chưa có nội dung câu hỏi)"),
    images: images.slice(0, 6),
    options,
    answers: choice ? answers : [],
    accepts: choice ? [] : draft.accepts,
    explanation: draft.explanation.map((line) => takePictures(clean(line), [], false)).filter(Boolean).join("\n"),
  };
}

const start = (number: number): Draft => ({
  number,
  text: [],
  options: [],
  answers: new Set(),
  accepts: [],
  explanation: [],
  tail: "text",
});

export function parseExam(source: string): ParsedQuestion[] {
  const lines = source.replace(/\r\n?/g, "\n").replace(/[\u00a0\t]/g, " ").replace(/\u200b/g, "").split("\n");
  const { body, key } = takeKey(lines);
  const titled = body.some((line) => TITLED.test(line));
  const numbered = !titled && body.some((line) => Number(line.match(NUMBERED)?.[1]) === 1);

  const drafts: Draft[] = [];
  let current: Draft | null = null;
  let last = 0;

  const open = (number: number, rest: string) => {
    current = start(number);
    drafts.push(current);
    last = number;
    if (rest.trim()) read(rest);
  };

  function read(line: string) {
    const draft = current;
    if (!draft) return;
    const answer = line.match(ANSWER);
    if (answer) {
      const value = clean(answer[1]);
      if (draft.options.length && /^[A-H](?:\s*[,;&]?\s*(?:và\s*)?[A-H])*\.?$/iu.test(value)) lettersOf(value.replace(/và/giu, "")).forEach((at) => draft.answers.add(at));
      else if (!draft.options.length) draft.accepts = value.split(/\s*(?:\||\bhoặc\b)\s*/iu).map((part) => part.replace(/\.$/, "")).filter(Boolean);
      return;
    }
    const explain = line.match(EXPLAIN);
    if (explain) {
      draft.tail = "explanation";
      if (explain[1]) draft.explanation.push(explain[1]);
      return;
    }
    if (draft.tail !== "explanation" && addOptions(draft, line)) return;
    if (draft.tail === "explanation") draft.explanation.push(line);
    else if (draft.tail === "option") draft.options[draft.options.length - 1] = clean(`${draft.options[draft.options.length - 1]} ${line}`);
    else draft.text.push(line);
  }

  for (const line of body) {
    if (!line.trim()) {
      // Đề không đánh số câu: mỗi đoạn cách nhau một dòng trống là một câu.
      if (!titled && !numbered && current !== null && ((current as Draft).options.length > 0 || (current as Draft).accepts.length > 0)) current = null;
      continue;
    }
    if (SECTION.test(line) || /^\s*(?:bảng\s*)?đáp\s*án\s*:?\s*$/iu.test(line)) {
      current = null;
      last = 0;
      continue;
    }
    if (titled) {
      const head = line.match(TITLED);
      if (head) {
        open(Number(head[1]), head[2]);
        continue;
      }
    } else if (numbered) {
      const head = line.match(NUMBERED);
      if (head && Number(head[1]) === last + 1) {
        open(Number(head[1]), head[2]);
        continue;
      }
    } else if (current === null) {
      open(drafts.length + 1, line);
      continue;
    }
    read(line);
  }
  return drafts.map((draft) => finish(draft, key)).filter((question): question is ParsedQuestion => question !== null);
}

export const PASTE_EXAMPLE = `Câu 1. Thủ đô của Việt Nam là thành phố nào?
A. Huế
*B. Hà Nội
C. Đà Nẵng
D. Cần Thơ

Câu 2. Số nào là số nguyên tố?   A. 4   B. 6   C. 7   D. 9
Đáp án: C

Câu 3. Một nửa của 5 là bao nhiêu?
Đáp án: 2,5
Lời giải: 5 : 2 = 2,5`;
