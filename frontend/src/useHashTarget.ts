import { useEffect } from "react";
import { useLocation } from "react-router-dom";

/** Cuộn tới phần tử có id trong đường dẫn (#cau-3) sau khi dữ liệu của trang đã tải xong. */
export function useHashTarget(ready: boolean) {
  const { hash } = useLocation();
  useEffect(() => {
    if (!ready || !hash) return;
    document.getElementById(decodeURIComponent(hash.slice(1)))?.scrollIntoView({ block: "start" });
  }, [ready, hash]);
}
