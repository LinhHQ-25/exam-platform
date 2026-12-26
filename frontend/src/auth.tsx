import { createContext, useCallback, useContext, useEffect, useState, type ReactNode } from "react";

import { api, SESSION_EXPIRED_EVENT, type User } from "./api";

interface AuthContextValue {
  user: User | null;
  loading: boolean;
  /** Mở trang mà không hỏi được máy chủ: chưa biết đã đăng nhập hay chưa, nên không đẩy ra trang đăng nhập. */
  offline: boolean;
  retry: () => void;
  notice: string;
  login: (email: string, password: string, otp?: string) => Promise<void>;
  logout: () => Promise<void>;
  /** Đọc lại người dùng của phiên hiện tại. */
  refresh: () => Promise<void>;
  updateUser: (user: User) => void;
  clearNotice: () => void;
}

const AuthContext = createContext<AuthContextValue | null>(null);
const currentUser = () => api<{ user: User | null }>("/auth/session").then((session) => session.user);

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<User | null>(null);
  const [loading, setLoading] = useState(true);
  const [notice, setNotice] = useState("");
  const [offline, setOffline] = useState(false);

  const retry = useCallback(() => {
    setLoading(true);
    currentUser()
      .then((next) => {
        setUser(next);
        setOffline(false);
      })
      .catch(() => setOffline(true))
      .finally(() => setLoading(false));
  }, []);

  useEffect(() => {
    // Bản cũ lưu token trong localStorage; xoá đi để không còn nằm lại trên máy.
    try {
      localStorage.removeItem("exam_platform_token");
    } catch {
      // Trình duyệt chặn lưu trữ thì không có gì để xoá.
    }
    retry();
  }, [retry]);

  useEffect(() => {
    function onExpired() {
      setUser((current) => {
        if (current) setNotice("Phiên đăng nhập đã hết hạn. Đăng nhập lại để tiếp tục.");
        return null;
      });
    }
    window.addEventListener(SESSION_EXPIRED_EVENT, onExpired);
    return () => window.removeEventListener(SESSION_EXPIRED_EVENT, onExpired);
  }, []);

  // Yêu cầu xác nhận giảng viên được duyệt trong lúc đang mở trang: quay lại tab là thấy ngay quyền mới.
  const waiting = user?.role === "tutor";
  useEffect(() => {
    if (!waiting) return;
    const refresh = () => {
      if (document.visibilityState === "visible") currentUser().then(setUser).catch(() => undefined);
    };
    document.addEventListener("visibilitychange", refresh);
    return () => document.removeEventListener("visibilitychange", refresh);
  }, [waiting]);

  const login = useCallback(async (email: string, password: string, otp = "") => {
    await api("/auth/login", { form: { username: email, password, otp } });
    setUser(await currentUser());
    setNotice("");
  }, []);

  const logout = useCallback(async () => {
    try {
      await api("/auth/logout", { method: "POST" });
    } finally {
      setUser(null);
    }
  }, []);

  const refresh = useCallback(async () => setUser(await currentUser()), []);
  const clearNotice = useCallback(() => setNotice(""), []);

  return (
    <AuthContext.Provider value={{ user, loading, offline, retry, notice, login, logout, refresh, updateUser: setUser, clearNotice }}>
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const value = useContext(AuthContext);
  if (!value) throw new Error("useAuth phải nằm trong AuthProvider");
  return value;
}
