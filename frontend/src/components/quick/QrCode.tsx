import qrcode from "qrcode-generator";
import { useMemo } from "react";

/** Mã QR vẽ bằng một đường SVG, nét ở mọi kích thước khi chiếu lên màn hình lớn. */
export default function QrCode({ text, label }: { text: string; label: string }) {
  const { size, path } = useMemo(() => {
    const code = qrcode(0, "M");
    code.addData(text);
    code.make();
    const count = code.getModuleCount();
    let drawn = "";
    for (let row = 0; row < count; row += 1) for (let column = 0; column < count; column += 1) if (code.isDark(row, column)) drawn += `M${column + 2} ${row + 2}h1v1h-1z`;
    return { size: count + 4, path: drawn };
  }, [text]);
  return (
    <svg className="qr" viewBox={`0 0 ${size} ${size}`} role="img" aria-label={label} shapeRendering="crispEdges">
      <rect width={size} height={size} fill="#fff" />
      <path d={path} fill="#10231f" />
    </svg>
  );
}
