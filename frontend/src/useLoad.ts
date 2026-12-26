import { useCallback, useEffect, useRef, useState } from "react";

import { ApiError } from "./api";

// Tải dữ liệu một lần khi vào trang, có trạng thái đang tải, lỗi và hàm tải lại.
export function useLoad<T>(load: () => Promise<T>, deps: unknown[] = []) {
  const [data, setData] = useState<T | null>(null);
  const [error, setError] = useState<ApiError | null>(null);
  const [loading, setLoading] = useState(true);

  // eslint-disable-next-line react-hooks/exhaustive-deps
  const run = useCallback(load, deps);

  // Chuyển nhanh giữa hai trang thì câu trả lời tới sau có thể là của trang cũ; chỉ nhận lượt hỏi mới nhất.
  const latest = useRef(0);

  const reload = useCallback(async () => {
    const turn = (latest.current += 1);
    setLoading(true);
    setError(null);
    try {
      const next = await run();
      if (turn === latest.current) setData(next);
    } catch (caught) {
      if (turn === latest.current) setError(caught instanceof ApiError ? caught : new ApiError(0, "Không tải được dữ liệu. Thử lại."));
    } finally {
      if (turn === latest.current) setLoading(false);
    }
  }, [run]);

  useEffect(() => {
    void reload();
  }, [reload]);

  return { data, setData, error, loading, reload };
}
