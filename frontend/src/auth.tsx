import { createContext, useCallback, useContext, useEffect, useState, type ReactNode } from "react";

import { api, SESSION_EXPIRED_EVENT, type User } from "./api";

interface AuthContextValue {
  user: User | null;
  loading: boolean;
  notice: string;
  login: (email: string, password: string) => Promise<void>;
  logout: () => Promise<void>;
  updateUser: (user: User) => void;
  clearNotice: () => void;
}

const AuthContext = createContext<AuthContextValue | null>(null);
const currentUser = () => api<{ user: User | null }>("/auth/session").then((session) => session.user);

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<User | null>(null);
  const [loading, setLoading] = useState(true);
  const [notice, setNotice] = useState("");

  useEffect(() => {
    // Bản cũ lưu token trong localStorage; xoá đi để không còn nằm lại trên máy.
    try {
      localStorage.removeItem("exam_platform_token");
    } catch {
      // Trình duyệt chặn lưu trữ thì không có gì để xoá.
    }
    currentUser()
      .then(setUser)
      .catch(() => setUser(null))
      .finally(() => setLoading(false));
  }, []);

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

  const login = useCallback(async (email: string, password: string) => {
    await api("/auth/login", { form: { username: email, password } });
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

  const clearNotice = useCallback(() => setNotice(""), []);

  return (
    <AuthContext.Provider value={{ user, loading, notice, login, logout, updateUser: setUser, clearNotice }}>
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const value = useContext(AuthContext);
  if (!value) throw new Error("useAuth phải nằm trong AuthProvider");
  return value;
}
