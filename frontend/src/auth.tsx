import { createContext, useCallback, useContext, useEffect, useState, type ReactNode } from "react";

import { api, getToken, SESSION_EXPIRED_EVENT, setToken, type User } from "./api";

interface AuthContextValue {
  user: User | null;
  loading: boolean;
  notice: string;
  login: (email: string, password: string) => Promise<void>;
  logout: () => void;
  clearNotice: () => void;
}

const AuthContext = createContext<AuthContextValue | null>(null);

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<User | null>(null);
  const [loading, setLoading] = useState(() => getToken() !== null);
  const [notice, setNotice] = useState("");

  useEffect(() => {
    if (!getToken()) return;
    api<User>("/auth/me")
      .then(setUser)
      .catch(() => setToken(null))
      .finally(() => setLoading(false));
  }, []);

  useEffect(() => {
    function onExpired() {
      setToken(null);
      setUser(null);
      setNotice("Phiên đăng nhập đã hết hạn. Đăng nhập lại để tiếp tục.");
    }
    window.addEventListener(SESSION_EXPIRED_EVENT, onExpired);
    return () => window.removeEventListener(SESSION_EXPIRED_EVENT, onExpired);
  }, []);

  const login = useCallback(async (email: string, password: string) => {
    const result = await api<{ access_token: string }>("/auth/login", {
      form: { username: email, password },
    });
    setToken(result.access_token);
    setUser(await api<User>("/auth/me"));
    setNotice("");
  }, []);

  const logout = useCallback(() => {
    setToken(null);
    setUser(null);
  }, []);

  const clearNotice = useCallback(() => setNotice(""), []);

  return (
    <AuthContext.Provider value={{ user, loading, notice, login, logout, clearNotice }}>
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const value = useContext(AuthContext);
  if (!value) throw new Error("useAuth phải nằm trong AuthProvider");
  return value;
}
