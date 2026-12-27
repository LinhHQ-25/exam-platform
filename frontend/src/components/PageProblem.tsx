import { Link } from "react-router-dom";

import type { ApiError } from "../api";
import { useAuth } from "../auth";
import { useDocumentTitle } from "../useDocumentTitle";
import { HOME } from "../workspace";
import EmptyState from "./EmptyState";

function Missing() {
  useDocumentTitle("Không tìm thấy trang");
  const { user } = useAuth();
  return (
    <div className="page page-problem">
      <EmptyState title="Không tìm thấy trang này">
        Nội dung có thể đã bị xoá, hoặc bạn không có quyền xem. <Link to={user ? HOME[user.role] : "/"}>Về trang chính</Link>
      </EmptyState>
    </div>
  );
}

/** Một phần của trang không tải được: báo ngay tại chỗ và cho thử lại, phần còn lại vẫn dùng bình thường. */
export function InlineProblem({ error, onRetry }: { error: ApiError; onRetry: () => void }) {
  return (
    <div className="alert alert-danger" role="alert">
      {error.message}{" "}
      <button type="button" className="text-button" onClick={onRetry}>
        Thử lại
      </button>
    </div>
  );
}

/** Trang trong khu làm việc không tải được. Không có dữ liệu thì nói là không tìm thấy; mất mạng hay máy chủ bận thì cho thử lại tại chỗ. */
export default function PageProblem({ error, onRetry }: { error: ApiError | null; onRetry: () => void }) {
  if (!error || error.status === 404 || error.status === 422) return <Missing />;
  return (
    <div className="page page-problem">
      <EmptyState title={error.status === 0 ? "Mất kết nối" : "Chưa tải được trang này"}>
        {error.message}{" "}
        <button type="button" className="text-button" onClick={onRetry}>
          Thử lại
        </button>
      </EmptyState>
    </div>
  );
}
