import { useEffect } from "react";
import { Outlet, useLocation } from "react-router-dom";

import SiteFooter from "./SiteFooter";
import SiteHeader from "./SiteHeader";

export default function PublicLayout() {
  const location = useLocation();
  useEffect(() => {
    if (location.hash) {
      const target = document.getElementById(location.hash.slice(1));
      if (target) {
        target.scrollIntoView({ behavior: "smooth", block: "start" });
        return;
      }
    }
    window.scrollTo(0, 0);
  }, [location.pathname, location.hash]);

  return (
    <div className="public">
      <a className="skip-link" href="#noi-dung">
        Bỏ qua đến nội dung
      </a>
      <SiteHeader />
      <div id="noi-dung" className="public-main">
        <Outlet />
      </div>
      <SiteFooter />
    </div>
  );
}
