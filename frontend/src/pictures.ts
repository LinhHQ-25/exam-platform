import { api } from "./api";
import type { PictureOut } from "./api-types";

export const MAX_PICTURES = 6;
const LONGEST = 1600;
const SMALL = 600 * 1024;

export const pictureUrl = (id: string) => `/api/pictures/${id}`;

const toBlob = (canvas: HTMLCanvasElement, type: string, quality: number) =>
  new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, type, quality));

/** Vẽ lại ảnh nhỏ hơn trước khi gửi: ảnh chụp từ điện thoại nặng hơn chục MB và mang theo cả vị trí chụp. */
export async function redraw(file: Blob, longest: number, quality: number): Promise<Blob> {
  const image = await createImageBitmap(file, { imageOrientation: "from-image" }).catch(() => null);
  if (!image) throw new Error("Không mở được ảnh này. Hãy dùng ảnh JPG, PNG hoặc WebP.");
  const scale = Math.min(1, longest / Math.max(image.width, image.height));
  const canvas = document.createElement("canvas");
  canvas.width = Math.max(1, Math.round(image.width * scale));
  canvas.height = Math.max(1, Math.round(image.height * scale));
  const context = canvas.getContext("2d")!;
  context.fillStyle = "#fff";
  context.fillRect(0, 0, canvas.width, canvas.height);
  context.drawImage(image, 0, 0, canvas.width, canvas.height);
  image.close();
  // Safari cũ không nén được WebP và trả về PNG; khi đó dùng JPEG cho nhẹ.
  const webp = await toBlob(canvas, "image/webp", quality);
  const small = webp?.type === "image/webp" ? webp : await toBlob(canvas, "image/jpeg", quality);
  canvas.width = canvas.height = 0; // trả bộ nhớ ngay, điện thoại yếu chụp vài trang liên tiếp là hết
  if (!small) throw new Error("Trình duyệt không nén được ảnh này.");
  return small;
}

/** Hình minh hoạ đã nhỏ sẵn thì giữ nguyên tệp, để đường nét của sơ đồ không bị mờ vì nén lại. */
async function shrink(file: File): Promise<Blob> {
  if (file.type === "image/png" && file.size <= SMALL) {
    const image = await createImageBitmap(file).catch(() => null);
    const fits = image !== null && Math.max(image.width, image.height) <= LONGEST;
    image?.close();
    if (fits) return file;
  }
  return redraw(file, LONGEST, 0.9);
}

export async function uploadPicture(file: File): Promise<string> {
  const body = new FormData();
  body.append("file", await shrink(file), "hinh");
  return (await api<PictureOut>("/pictures", { body })).id;
}

export const imagesIn = (data: DataTransfer | null) => [...(data?.files ?? [])].filter((file) => file.type.startsWith("image/"));
