import "@fontsource/be-vietnam-pro/400.css";
import "@fontsource/be-vietnam-pro/500.css";
import "@fontsource/be-vietnam-pro/600.css";
import "@fontsource/be-vietnam-pro/700.css";
import "@fontsource-variable/lexend";
import "./styles.css";

import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { BrowserRouter } from "react-router-dom";

import App from "./App";
import { AuthProvider } from "./auth";
import CrashGuard from "./components/CrashGuard";

// Web vừa được cập nhật trong lúc trang đang mở: tệp cũ không còn nữa thì tải lại một lần để lấy bản mới.
window.addEventListener("vite:preloadError", () => {
  const last = Number(sessionStorage.getItem("tai-lai") ?? 0);
  if (Date.now() - last < 30_000) return;
  sessionStorage.setItem("tai-lai", String(Date.now()));
  window.location.reload();
});

createRoot(document.getElementById("root")!).render(
  <StrictMode>
    <CrashGuard>
      <BrowserRouter>
        <AuthProvider>
          <App />
        </AuthProvider>
      </BrowserRouter>
    </CrashGuard>
  </StrictMode>,
);
