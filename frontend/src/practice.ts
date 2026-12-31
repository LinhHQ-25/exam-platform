/** Những quy ước chung của phần ôn tập, dùng ở cả trang sinh viên lẫn trang giảng viên. */

export const COUNTS = [10, 20, 30];

export const chapterName = (chapter: string) => chapter || "Chưa ghi chương";

/** Số câu mỗi lượt lấy từ địa chỉ trang; địa chỉ gõ sai thì về mức mặc định. */
export function clampCount(value: string | null): number {
  const count = Number(value);
  return Number.isInteger(count) && count >= 1 && count <= 50 ? count : COUNTS[0];
}

export function sessionLink(courseId: number, options: { chapter?: string; count?: number; wrong?: boolean }): string {
  const search = new URLSearchParams();
  if (options.chapter !== undefined) search.set("chuong", options.chapter);
  if (options.count && options.count !== COUNTS[0]) search.set("so", String(options.count));
  if (options.wrong) search.set("sai", "1");
  const text = search.toString();
  return `/on-tap/hoc-phan/${courseId}/lam${text ? `?${text}` : ""}`;
}

/** Phần trăm tròn, nhưng chưa xong thì không bao giờ hiện 100% và đã bắt đầu thì không hiện 0%. */
export function share(part: number, total: number): number {
  if (total <= 0 || part <= 0) return 0;
  if (part >= total) return 100;
  return Math.min(99, Math.max(1, Math.round((part / total) * 100)));
}
