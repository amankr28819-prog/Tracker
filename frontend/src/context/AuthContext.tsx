import React, { createContext, useCallback, useContext, useEffect, useState } from "react";
import { api, setCsrfToken, setUnauthorizedHandler } from "../api";
import type { AuthOwner } from "../types";

interface AuthContextValue {
  authenticated: boolean;
  loading: boolean;
  owner: AuthOwner | null;
  setupRequired: boolean;
  canBootstrap: boolean;
  authNotice: string | null;
  clearAuthNotice: () => void;
  login: (identifier: string, password: string) => Promise<void>;
  setupOwner: (email: string, username: string, password: string) => Promise<void>;
  logout: () => Promise<void>;
  refreshAuth: () => Promise<void>;
}

const AuthContext = createContext<AuthContextValue | null>(null);

export const AuthProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [authenticated, setAuthenticated] = useState(false);
  const [loading, setLoading] = useState(true);
  const [owner, setOwner] = useState<AuthOwner | null>(null);
  const [setupRequired, setSetupRequired] = useState(false);
  const [canBootstrap, setCanBootstrap] = useState(false);
  const [authNotice, setAuthNotice] = useState<string | null>(null);

  const refreshAuth = useCallback(async () => {
    try {
      const status = await api.getAuthStatus();
      setAuthenticated(status.authenticated);
      setOwner(status.owner);
      setSetupRequired(status.setup_required);
      setCanBootstrap(status.can_bootstrap);
      setCsrfToken(status.csrf_token);
    } catch {
      setAuthenticated(false);
      setOwner(null);
      setCsrfToken(null);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    setUnauthorizedHandler(() => {
      setAuthenticated(false);
      setOwner(null);
      setCsrfToken(null);
      setAuthNotice("Your session expired or was signed out. Please sign in again.");
    });
    refreshAuth();
    return () => setUnauthorizedHandler(null);
  }, [refreshAuth]);

  const login = useCallback(async (identifier: string, password: string) => {
    const res = await api.login(identifier, password);
    setCsrfToken(res.csrf_token);
    setOwner(res.owner);
    setAuthenticated(true);
    setSetupRequired(false);
    setCanBootstrap(false);
    setAuthNotice(null);
  }, []);

  const setupOwner = useCallback(async (email: string, username: string, password: string) => {
    const res = await api.setupOwner(email, username, password);
    setCsrfToken(res.csrf_token);
    setOwner(res.owner);
    setAuthenticated(true);
    setSetupRequired(false);
    setCanBootstrap(false);
    setAuthNotice(null);
  }, []);

  const logout = useCallback(async () => {
    try {
      await api.logout();
    } finally {
      setCsrfToken(null);
      setAuthenticated(false);
      setOwner(null);
    }
  }, []);

  return (
    <AuthContext.Provider
      value={{
        authenticated,
        loading,
        owner,
        setupRequired,
        canBootstrap,
        authNotice,
        clearAuthNotice: () => setAuthNotice(null),
        login,
        setupOwner,
        logout,
        refreshAuth,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
};

export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error("useAuth must be used within AuthProvider");
  return ctx;
}
