import { useEffect } from "react";
import { Outlet, useLocation } from "react-router-dom";

import SiteFooter from "./SiteFooter";
import SiteHeader from "./SiteHeader";

export default function PublicLayout() {
  const location = useLocation();
  useEffect(() => {
    window.scrollTo(0, 0);
  }, [location.pathname]);

  return (
    <div className="public">
      <a className="skip-link" href="#noi-dung">
        Bỏ qua đến nội dung
      </a>
      <SiteHeader />
      <p className="demo-notice">
        <span className="container">
          Bản đang phát triển: một số tính năng chưa hoạt động, đề và giáo viên trên trang là dữ liệu minh hoạ.
        </span>
      </p>
      <div id="noi-dung" className="public-main">
        <Outlet />
      </div>
      <SiteFooter />
    </div>
  );
}
