import { api } from "./api";
import type { PictureOut } from "./api-types";

export const MAX_PICTURES = 6;
const LONGEST = 1600;
const SMALL = 600 * 1024;

export const pictureUrl = (id: string) => `/api/pictures/${id}`;

const toBlob = (canvas: HTMLCanvasElement, type: string, quality: number) =>
  new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, type, quality));

/** Thu nhỏ và nén lại trước khi gửi: ảnh chụp từ điện thoại nặng hơn chục MB và mang theo cả vị trí chụp. */
async function shrink(file: File): Promise<Blob> {
  const image = await createImageBitmap(file, { imageOrientation: "from-image" }).catch(() => null);
  if (!image) throw new Error("Không mở được ảnh này. Hãy dùng ảnh JPG, PNG hoặc WebP.");
  const scale = Math.min(1, LONGEST / Math.max(image.width, image.height));
  if (scale === 1 && file.size <= SMALL && file.type === "image/png") return file;
  const canvas = document.createElement("canvas");
  canvas.width = Math.max(1, Math.round(image.width * scale));
  canvas.height = Math.max(1, Math.round(image.height * scale));
  const context = canvas.getContext("2d")!;
  context.fillStyle = "#fff";
  context.fillRect(0, 0, canvas.width, canvas.height);
  context.drawImage(image, 0, 0, canvas.width, canvas.height);
  image.close();
  // Safari cũ không nén được WebP và trả về PNG; khi đó dùng JPEG cho nhẹ.
  const webp = await toBlob(canvas, "image/webp", 0.9);
  const small = webp?.type === "image/webp" ? webp : await toBlob(canvas, "image/jpeg", 0.88);
  if (!small) throw new Error("Trình duyệt không nén được ảnh này.");
  return small;
}

export async function uploadPicture(file: File): Promise<string> {
  const body = new FormData();
  body.append("file", await shrink(file), "hinh");
  return (await api<PictureOut>("/pictures", { body })).id;
}

export const imagesIn = (data: DataTransfer | null) => [...(data?.files ?? [])].filter((file) => file.type.startsWith("image/"));
