"use client";

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useRef,
  useState,
  type ReactNode,
} from "react";
import { toast } from "sonner";

import {
  ApiError,
  adminLogin as adminLoginRequest,
  callApi,
  getCurrentUser,
  login as loginRequest,
  refreshTokens,
  register as registerRequest,
} from "@/lib/api";
import type { AuthUser, TokenPair } from "@/lib/types";

type AuthContextValue = {
  user: AuthUser | null;
  isLoading: boolean;
  login: (email: string, password: string) => Promise<void>;
  adminLogin: (email: string, password: string) => Promise<void>;
  register: (email: string, password: string) => Promise<void>;
  logout: () => void;
  api: <T>(path: string, options?: RequestInit) => Promise<T>;
};

const AuthContext = createContext<AuthContextValue | null>(null);
const ACCESS_TOKEN_KEY = "quanh-day.access";
const REFRESH_TOKEN_KEY = "quanh-day.refresh";

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<AuthUser | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const tokens = useRef<{ access: string; refresh: string } | null>(null);
  const refreshInFlight = useRef<Promise<TokenPair | null> | null>(null);

  const applyTokens = useCallback((pair: TokenPair) => {
    tokens.current = { access: pair.access_token, refresh: pair.refresh_token };
    window.sessionStorage.setItem(ACCESS_TOKEN_KEY, pair.access_token);
    window.sessionStorage.setItem(REFRESH_TOKEN_KEY, pair.refresh_token);
    setUser(pair.user);
  }, []);

  const clearSession = useCallback(() => {
    tokens.current = null;
    window.sessionStorage.removeItem(ACCESS_TOKEN_KEY);
    window.sessionStorage.removeItem(REFRESH_TOKEN_KEY);
    setUser(null);
  }, []);

  const refreshSession = useCallback(
    (refreshToken?: string) => {
      if (refreshInFlight.current) return refreshInFlight.current;
      const currentRefresh = refreshToken ?? tokens.current?.refresh;
      if (!currentRefresh) return Promise.resolve(null);
      const pending = refreshTokens(currentRefresh)
        .then((pair) => {
          applyTokens(pair);
          return pair;
        })
        .catch((error: unknown) => {
          if (error instanceof ApiError && error.status === 401) {
            clearSession();
            return null;
          }
          throw error;
        })
        .finally(() => {
          refreshInFlight.current = null;
        });
      refreshInFlight.current = pending;
      return pending;
    },
    [applyTokens, clearSession],
  );

  useEffect(() => {
    let active = true;
    const storedRefresh = window.sessionStorage.getItem(REFRESH_TOKEN_KEY);
    const storedAccess = window.sessionStorage.getItem(ACCESS_TOKEN_KEY);
    if (!storedRefresh) {
      void Promise.resolve().then(() => setIsLoading(false));
      return () => {
        active = false;
      };
    }
    if (storedAccess) tokens.current = { access: storedAccess, refresh: storedRefresh };
    void Promise.resolve()
      .then(async () => {
        if (storedAccess) {
          try {
            const currentUser = await getCurrentUser(storedAccess);
            if (active) setUser(currentUser);
            return;
          } catch (error) {
            if (!(error instanceof ApiError) || error.status !== 401) throw error;
          }
        }
        await refreshSession(storedRefresh);
      })
      .catch((error: unknown) => {
        if (active) toast.error(error instanceof Error ? error.message : "Không thể khôi phục phiên đăng nhập.");
      })
      .finally(() => {
        if (active) setIsLoading(false);
      });
    return () => {
      active = false;
    };
  }, [refreshSession]);

  const login = useCallback(
    async (email: string, password: string) => applyTokens(await loginRequest(email, password)),
    [applyTokens],
  );

  const adminLogin = useCallback(
    async (email: string, password: string) =>
      applyTokens(await adminLoginRequest(email, password)),
    [applyTokens],
  );

  const register = useCallback(
    async (email: string, password: string) =>
      applyTokens(await registerRequest(email, password)),
    [applyTokens],
  );

  const api = useCallback(
    async <T,>(path: string, options: RequestInit = {}) => {
      const accessToken = tokens.current?.access;
      if (!accessToken) throw new ApiError("Vui lòng đăng nhập để tiếp tục.", 401);
      const makeRequest = (token: string) =>
        callApi<T>(path, {
          ...options,
          headers: {
            ...Object.fromEntries(new Headers(options.headers).entries()),
            Authorization: `Bearer ${token}`,
          },
        });
      try {
        return await makeRequest(accessToken);
      } catch (error) {
        if (!(error instanceof ApiError) || error.status !== 401) throw error;
        const nextPair = await refreshSession();
        if (!nextPair) throw error;
        return makeRequest(nextPair.access_token);
      }
    },
    [refreshSession],
  );

  const value: AuthContextValue = {
    user,
    isLoading,
    login,
    adminLogin,
    register,
    logout: clearSession,
    api,
  };

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth() {
  const context = useContext(AuthContext);
  if (!context) throw new Error("useAuth phải được sử dụng bên trong AuthProvider.");
  return context;
}
