"use client";

import React, { createContext, useCallback, useContext, useEffect, useState } from "react";

interface AuthUser {
  id: number;
  email: string;
  username: string;
}

interface AuthCtx {
  authUser: AuthUser | null;
  setAuthUser: (u: AuthUser | null) => void;
  refreshAuth: () => Promise<void>;
}

const AuthContext = createContext<AuthCtx | null>(null);

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [authUser, setAuthUser] = useState<AuthUser | null>(null);

  const refreshAuth = useCallback(async () => {
    try {
      const res = await fetch("/api/auth/me", { credentials: "include" });
      const data = await res.json();
      setAuthUser(data.user ?? null);
    } catch {
      setAuthUser(null);
    }
  }, []);

  useEffect(() => {
    refreshAuth();
  }, [refreshAuth]);

  return <AuthContext.Provider value={{ authUser, setAuthUser, refreshAuth }}>{children}</AuthContext.Provider>;
}

export function useAuth(): AuthCtx {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error("useAuth must be used within AuthProvider");
  return ctx;
}
