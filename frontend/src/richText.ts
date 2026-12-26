// Công thức viết trong chữ thường, giữa hai dấu $ như trong Word hay các trang học tập: "Giải $x^2 = 4$".
// Tách riêng khỏi phần vẽ để kiểm thử được mà không cần trình duyệt.

export type Segment = { kind: "text"; text: string } | { kind: "math"; text: string; block: boolean; raw: string };

// Theo quy ước của Pandoc: sau dấu $ mở và trước dấu $ đóng không có khoảng trắng, ngay sau dấu $ đóng không phải chữ hay số.
// Nhờ vậy "giá 5$ và 10$", "$x = $_GET", "$HOME:$PATH" hay "$5/$10" vẫn là chữ thường.
const MATH = /\$\$([^$]+?)\$\$|\\\[([\s\S]+?)\\\]|\\\(([\s\S]+?)\\\)|\$(?![\s$])((?:\\\$|[^$\n])*?(?:\\\$|[^\s\\$]))\$(?![\p{L}\d])/gu;

export function splitMath(text: string): Segment[] {
  const out: Segment[] = [];
  let last = 0;
  for (const match of text.matchAll(MATH)) {
    if (match.index > last) out.push({ kind: "text", text: text.slice(last, match.index) });
    const block = match[1] !== undefined || match[2] !== undefined;
    out.push({ kind: "math", text: (match[1] ?? match[2] ?? match[3] ?? match[4]).trim(), block, raw: match[0] });
    last = match.index + match[0].length;
  }
  if (last < text.length) out.push({ kind: "text", text: text.slice(last) });
  return out;
}

export const hasMath = (text: string) => splitMath(text).some((part) => part.kind === "math");

/** Bản chữ thuần cho dòng tóm tắt, tiêu đề và trình đọc màn hình: bỏ dấu $ và những lệnh LaTeX hay gặp. */
export function withoutMath(text: string): string {
  return splitMath(text)
    .map((part) =>
      part.kind === "text"
        ? part.text
        : part.text
            .replace(/\\[td]?frac\{([^{}]*)\}\{([^{}]*)\}/g, "$1/$2")
            .replace(/\\sqrt\{([^{}]*)\}/g, "√($1)")
            .replace(/\\text\{([^{}]*)\}/g, "$1")
            .replace(/\\(?:left|right|,|;|!|quad)\s?/g, "")
            .replace(/\\([a-zA-Z]+)\s?/g, (_, name: string) => PLAIN[name] ?? name)
            .replace(/\{([^{}]*)\}/g, "$1")
            .replace(/[{}]/g, ""),
    )
    .join("");
}

const PLAIN: Record<string, string> = {
  alpha: "α", beta: "β", gamma: "γ", delta: "δ", Delta: "Δ", lambda: "λ", mu: "μ", pi: "π", sigma: "σ", omega: "ω", theta: "θ", varphi: "φ",
  times: "×", cdot: "·", div: ":", pm: "±", le: "≤", leq: "≤", ge: "≥", geq: "≥", ne: "≠", neq: "≠", approx: "≈", infty: "∞", in: "∈",
  to: "→", Rightarrow: "⇒", Leftrightarrow: "⇔", sum: "∑", int: "∫", circ: "°", angle: "∠", cup: "∪", cap: "∩", subset: "⊂",
};
