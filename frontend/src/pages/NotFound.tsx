import { Link } from "react-router-dom";

import Wordmark from "../components/Wordmark";
import { useDocumentTitle } from "../useDocumentTitle";

export default function NotFoundPage() {
  useDocumentTitle("Không tìm thấy trang");
  return (
    <main className="not-found">
      <div className="not-found-inner">
        <Wordmark />
        <p className="not-found-code">Lỗi 404</p>
        <h1 className="page-title">Không tìm thấy trang này</h1>
        <p className="page-intro">Đường dẫn có thể đã sai hoặc trang đã được chuyển đi.</p>
        <Link className="btn btn-secondary" to="/">
          Về trang chủ
        </Link>
      </div>
    </main>
  );
}
