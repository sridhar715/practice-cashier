import { createContext, useContext, useEffect, useState } from "react";
import { api, clearSession, saveSession } from "./api";

const AuthContext = createContext(null);

export function AuthProvider({ children }) {
  const [user, setUser] = useState(() => {
    try {
      return JSON.parse(localStorage.getItem("cashier_user"));
    } catch {
      return null;
    }
  });

  useEffect(() => {
    const expired = () => setUser(null);
    window.addEventListener("auth-expired", expired);
    return () => window.removeEventListener("auth-expired", expired);
  }, []);

  const login = async (username, password) => {
    const data = await api("/auth/login/", { method: "POST", body: { username, password } });
    saveSession(data.token, data.user);
    setUser(data.user);
  };

  const logout = async () => {
    try {
      await api("/auth/logout/", { method: "POST" });
    } catch {
      /* ignore - we clear the local session anyway */
    }
    clearSession();
    setUser(null);
  };

  return <AuthContext.Provider value={{ user, login, logout }}>{children}</AuthContext.Provider>;
}

export const useAuth = () => useContext(AuthContext);
