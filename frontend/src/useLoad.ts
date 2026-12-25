import { useCallback, useEffect, useState } from "react";

import { ApiError } from "./api";

// Tải dữ liệu một lần khi vào trang, có trạng thái đang tải, lỗi và hàm tải lại.
export function useLoad<T>(load: () => Promise<T>, deps: unknown[] = []) {
  const [data, setData] = useState<T | null>(null);
  const [error, setError] = useState<ApiError | null>(null);
  const [loading, setLoading] = useState(true);

  // eslint-disable-next-line react-hooks/exhaustive-deps
  const run = useCallback(load, deps);

  const reload = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      setData(await run());
    } catch (caught) {
      setError(caught instanceof ApiError ? caught : new ApiError(0, "Không tải được dữ liệu. Thử lại."));
    } finally {
      setLoading(false);
    }
  }, [run]);

  useEffect(() => {
    void reload();
  }, [reload]);

  return { data, setData, error, loading, reload };
}
