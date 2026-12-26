// Thư viện vẽ công thức nặng hơn cả trang làm bài, nên chỉ tải khi trong đề có công thức.
import "katex/dist/katex.min.css";

import katex from "katex";

export function draw(formula: string, block: boolean): string | null {
  try {
    return katex.renderToString(formula, {
      displayMode: block,
      throwOnError: true,
      strict: "ignore", // chữ tiếng Việt có dấu trong công thức vẫn vẽ được
      trust: false, // không cho công thức chèn đường dẫn hay ảnh
      maxExpand: 200,
      maxSize: 20,
    });
  } catch {
    return null; // viết sai cú pháp thì hiện nguyên văn, người ra đề nhìn là biết
  }
}
