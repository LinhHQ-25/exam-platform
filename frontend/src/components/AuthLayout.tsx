import type { ReactNode } from "react";
import { Link, useLocation } from "react-router-dom";

import Chalk from "./Chalk";
import Photo from "./Photo";
import Wordmark from "./Wordmark";

export default function AuthLayout({ children }: { children: ReactNode }) {
  const joining = useLocation().pathname === "/dang-ky";
  return (
    <div className="auth">
      <div className="auth-photo panel-board">
        {joining ? (
          <Photo name="da-lat" alt="Toà nhà gạch đỏ và tháp chuông của Trường Cao đẳng Đà Lạt" sizes="50vw" eager />
        ) : (
          <Photo name="san-truong" alt="Sân trường nhiều cây xanh nhìn qua mái vòm gỗ" sizes="50vw" eager />
        )}
        <p>
          {joining ? "Vào lớp chỉ với một mã sáu ký tự" : "Buổi kiểm tra hôm nay đang chờ bạn"}
          <Chalk />
        </p>
      </div>
      <div className="auth-side">
        <header className="auth-top">
          <Wordmark />
          <Link to="/">Về trang chủ</Link>
        </header>
        <main className="auth-main" id="noi-dung">
          <div className="auth-card">{children}</div>
        </main>
      </div>
    </div>
  );
}
