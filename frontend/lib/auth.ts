/**
 * AuthProvider context — OTP-based phone auth with JWT tokens.
 *
 * Storage strategy: localStorage (documented trade-off below).
 *
 * Trade-off note: httpOnly cookies would be more secure against XSS but
 * Next.js client components cannot set httpOnly cookies directly — that
 * requires a Route Handler or middleware.  For this demo we use localStorage
 * with the understanding that the CSP header restricts script-src and
 * the app does not render untrusted HTML.  Production hardening would use
 * Next.js Route Handlers to set httpOnly cookies server-side.
 */

"use client";

import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";

const BACKEND_URL =
  process.env.NEXT_PUBLIC_BACKEND_URL ?? "http://localhost:8000";

const ACCESS_TOKEN_KEY = "tata_auth_token";
const REFRESH_TOKEN_KEY = "tata_refresh_token";
const PROACTIVE_REFRESH_MS = 5 * 60 * 1000; // 5 minutes before expiry

// ---------------------------------------------------------------------------
// Types
// ---------------------------------------------------------------------------

export interface AuthCustomer {
  id: string;
  name: string;
  phone_last4?: string;
  role: "customer" | "admin";
  city?: string | null;
  email?: string | null;
  entity?: string;
  language?: string;
}

export interface AuthContextValue {
  customer: AuthCustomer | null;
  isAuthenticated: boolean;
  isLoading: boolean;
  accessToken: string | null;
  /** Step 1 — request OTP for phone number. Returns dev_code in mock mode. */
  login: (phone: string) => Promise<{ dev_code?: string }>;
  /** Step 2 — verify OTP; resolves on success, rejects with error message. */
  verify: (phone: string, code: string) => Promise<void>;
  logout: () => Promise<void>;
  /** Switch persona (admin/demo only). */
  switchPersona: (accessToken: string, customer: AuthCustomer) => void;
}

// ---------------------------------------------------------------------------
// JWT helpers (client-side decode — no verification, just reading claims)
// ---------------------------------------------------------------------------

function parseJwtExp(token: string): number | null {
  try {
    const parts = token.split(".");
    if (parts.length !== 3) return null;
    const payload = JSON.parse(
      atob(parts[1].replace(/-/g, "+").replace(/_/g, "/"))
    );
    return typeof payload.exp === "number" ? payload.exp : null;
  } catch {
    return null;
  }
}

function isTokenExpired(token: string): boolean {
  const exp = parseJwtExp(token);
  if (exp === null) return true;
  return Date.now() / 1000 > exp;
}

function msUntilExpiry(token: string): number {
  const exp = parseJwtExp(token);
  if (exp === null) return 0;
  return exp * 1000 - Date.now();
}

// ---------------------------------------------------------------------------
// Context
// ---------------------------------------------------------------------------

const AuthContext = createContext<AuthContextValue | null>(null);

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [customer, setCustomer] = useState<AuthCustomer | null>(null);
  const [accessToken, setAccessToken] = useState<string | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const refreshTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  // ---------------------------------------------------------------------------
  // Proactive refresh scheduling
  // ---------------------------------------------------------------------------

  const scheduleRefresh = useCallback((token: string) => {
    if (refreshTimerRef.current) {
      clearTimeout(refreshTimerRef.current);
    }
    const msLeft = msUntilExpiry(token) - PROACTIVE_REFRESH_MS;
    if (msLeft > 0) {
      refreshTimerRef.current = setTimeout(() => {
        void doRefresh();
      }, msLeft);
    }
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  const doRefresh = useCallback(async () => {
    const refreshToken =
      typeof window !== "undefined"
        ? localStorage.getItem(REFRESH_TOKEN_KEY)
        : null;
    if (!refreshToken) return;

    try {
      const res = await fetch(`${BACKEND_URL}/api/auth/refresh`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ refresh_token: refreshToken }),
      });
      if (!res.ok) {
        // Refresh failed — log out
        setCustomer(null);
        setAccessToken(null);
        localStorage.removeItem(ACCESS_TOKEN_KEY);
        localStorage.removeItem(REFRESH_TOKEN_KEY);
        return;
      }
      const data: { access_token: string; refresh_token: string } =
        await res.json();
      localStorage.setItem(ACCESS_TOKEN_KEY, data.access_token);
      localStorage.setItem(REFRESH_TOKEN_KEY, data.refresh_token);
      setAccessToken(data.access_token);
      scheduleRefresh(data.access_token);
    } catch {
      // Network failure — stay logged in, will retry on next schedule
    }
  }, [scheduleRefresh]);

  // ---------------------------------------------------------------------------
  // Restore session on mount
  // ---------------------------------------------------------------------------

  useEffect(() => {
    const restore = async () => {
      const stored =
        typeof window !== "undefined"
          ? localStorage.getItem(ACCESS_TOKEN_KEY)
          : null;
      const refresh =
        typeof window !== "undefined"
          ? localStorage.getItem(REFRESH_TOKEN_KEY)
          : null;

      if (!stored || !refresh) {
        setIsLoading(false);
        return;
      }

      if (isTokenExpired(stored)) {
        // Try refresh
        try {
          const res = await fetch(`${BACKEND_URL}/api/auth/refresh`, {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ refresh_token: refresh }),
          });
          if (!res.ok) throw new Error("refresh failed");
          const data: { access_token: string; refresh_token: string } =
            await res.json();
          localStorage.setItem(ACCESS_TOKEN_KEY, data.access_token);
          localStorage.setItem(REFRESH_TOKEN_KEY, data.refresh_token);
          setAccessToken(data.access_token);
          scheduleRefresh(data.access_token);
          await fetchAndSetMe(data.access_token);
        } catch {
          localStorage.removeItem(ACCESS_TOKEN_KEY);
          localStorage.removeItem(REFRESH_TOKEN_KEY);
        }
      } else {
        setAccessToken(stored);
        scheduleRefresh(stored);
        await fetchAndSetMe(stored);
      }
      setIsLoading(false);
    };
    void restore();
  }, [scheduleRefresh]); // eslint-disable-line react-hooks/exhaustive-deps

  const fetchAndSetMe = async (token: string) => {
    try {
      const res = await fetch(`${BACKEND_URL}/api/auth/me`, {
        headers: { Authorization: `Bearer ${token}` },
      });
      if (res.ok) {
        const data: AuthCustomer = await res.json();
        setCustomer(data);
      }
    } catch {
      // ignore
    }
  };

  // ---------------------------------------------------------------------------
  // login — request OTP
  // ---------------------------------------------------------------------------

  const login = useCallback(async (phone: string) => {
    const res = await fetch(`${BACKEND_URL}/api/auth/otp/request`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ phone }),
    });
    if (!res.ok) {
      const err = await res.json().catch(() => ({}));
      throw new Error(
        (err as { detail?: string }).detail ?? `OTP request failed (${res.status})`
      );
    }
    const data: { sent: boolean; dev_code?: string } = await res.json();
    return { dev_code: data.dev_code };
  }, []);

  // ---------------------------------------------------------------------------
  // verify — verify OTP and store tokens
  // ---------------------------------------------------------------------------

  const verify = useCallback(
    async (phone: string, code: string) => {
      const res = await fetch(`${BACKEND_URL}/api/auth/otp/verify`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ phone, code }),
      });
      if (!res.ok) {
        const err = await res.json().catch(() => ({}));
        throw new Error(
          (err as { detail?: string }).detail ?? `OTP verification failed (${res.status})`
        );
      }
      const data: {
        access_token: string;
        refresh_token: string;
        customer: AuthCustomer;
      } = await res.json();
      localStorage.setItem(ACCESS_TOKEN_KEY, data.access_token);
      localStorage.setItem(REFRESH_TOKEN_KEY, data.refresh_token);
      setAccessToken(data.access_token);
      setCustomer(data.customer);
      scheduleRefresh(data.access_token);
    },
    [scheduleRefresh]
  );

  // ---------------------------------------------------------------------------
  // logout
  // ---------------------------------------------------------------------------

  const logout = useCallback(async () => {
    const refreshToken =
      typeof window !== "undefined"
        ? localStorage.getItem(REFRESH_TOKEN_KEY)
        : null;
    if (refreshToken) {
      try {
        await fetch(`${BACKEND_URL}/api/auth/logout`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ refresh_token: refreshToken }),
        });
      } catch {
        // ignore network errors on logout
      }
    }
    localStorage.removeItem(ACCESS_TOKEN_KEY);
    localStorage.removeItem(REFRESH_TOKEN_KEY);
    setAccessToken(null);
    setCustomer(null);
    if (refreshTimerRef.current) {
      clearTimeout(refreshTimerRef.current);
    }
  }, []);

  // ---------------------------------------------------------------------------
  // switchPersona (admin demo only)
  // ---------------------------------------------------------------------------

  const switchPersona = useCallback(
    (token: string, cust: AuthCustomer) => {
      localStorage.setItem(ACCESS_TOKEN_KEY, token);
      setAccessToken(token);
      setCustomer(cust);
      scheduleRefresh(token);
    },
    [scheduleRefresh]
  );

  const value = useMemo<AuthContextValue>(
    () => ({
      customer,
      isAuthenticated: customer !== null,
      isLoading,
      accessToken,
      login,
      verify,
      logout,
      switchPersona,
    }),
    [customer, isLoading, accessToken, login, verify, logout, switchPersona]
  );

  return React.createElement(AuthContext.Provider, { value }, children);
}

const _NULL_AUTH: AuthContextValue = {
  customer: null,
  isAuthenticated: false,
  isLoading: false,
  accessToken: null,
  login: async () => ({}),
  verify: async () => {},
  logout: async () => {},
  switchPersona: () => {},
};

export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext);
  // Return a safe no-op context when rendered outside AuthProvider
  // (happens in unit tests that render individual components in isolation).
  if (ctx === null) {
    return _NULL_AUTH;
  }
  return ctx;
}
