import type { CSSProperties } from "react";

/** Màu nhận diện cho học phần, lớp: chọn ổn định theo tên để cùng học phần luôn cùng màu. */
export interface Tone {
  color: string;
  tint: string;
}

const TONES: Tone[] = [
  { color: "#2f5bd3", tint: "#e8eefc" },
  { color: "#c2410c", tint: "#fdeee5" },
  { color: "#0f766e", tint: "#e2f4f1" },
  { color: "#b45309", tint: "#fdf1dc" },
  { color: "#7c3aed", tint: "#f1eafe" },
  { color: "#15803d", tint: "#e5f5e9" },
  { color: "#9f1239", tint: "#fce7ec" },
  { color: "#0369a1", tint: "#e0f0fa" },
];

export function toneOf(key: string | number | null | undefined): Tone {
  const text = String(key ?? "");
  let hash = 0;
  for (const char of text) hash = (hash * 31 + char.charCodeAt(0)) >>> 0;
  return TONES[hash % TONES.length];
}

export function toneStyle(tone: Tone): CSSProperties {
  // Giao diện dùng một màu chủ đạo; giữ hàm để không phải sửa nơi gọi.
  void tone;
  return {};
}

/** Viết tắt tên học phần cho ô màu: "Cơ sở dữ liệu" → "CSDL", "Triết học" → "Triết". */
export function abbreviate(name: string): string {
  const words = name.replace(/[^\p{L}\p{N}\s]/gu, " ").split(/\s+/).filter(Boolean);
  if (words.length === 0) return "?";
  if (words.length <= 2) return words[0].slice(0, 5);
  return words
    .slice(0, 4)
    .map((word) => word.charAt(0).toUpperCase())
    .join("");
}
