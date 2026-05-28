/**
 * Frontend auth tests — AuthProvider, login flow, ProtectedRoute.
 */

import React from "react";
import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { render, screen, fireEvent, waitFor, act } from "@testing-library/react";
import { AuthProvider, useAuth } from "@/lib/auth";
import ProtectedRoute from "@/components/auth/ProtectedRoute";

// ---------------------------------------------------------------------------
// Mock Next.js navigation
// ---------------------------------------------------------------------------

const mockPush = vi.fn();
const mockReplace = vi.fn();
const mockPathname = "/explore";
const mockSearchParams = new URLSearchParams();

vi.mock("next/navigation", () => ({
  useRouter: () => ({ push: mockPush, replace: mockReplace }),
  usePathname: () => mockPathname,
  useSearchParams: () => mockSearchParams,
}));

// ---------------------------------------------------------------------------
// Mock fetch globally
// ---------------------------------------------------------------------------

const mockFetch = vi.fn();
global.fetch = mockFetch;

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------

function makeTokenPayload(exp: number, role = "customer", sub = "cust_test") {
  const header = btoa(JSON.stringify({ alg: "HS256", typ: "JWT" }));
  const payload = btoa(JSON.stringify({ sub, role, exp, iss: "tata-concierge" }));
  return `${header}.${payload}.fakesig`;
}

const FUTURE_EXP = Math.floor(Date.now() / 1000) + 3600;

// ---------------------------------------------------------------------------
// Test component to consume auth context
// ---------------------------------------------------------------------------

function AuthConsumer() {
  const { isAuthenticated, customer, isLoading, accessToken } = useAuth();
  if (isLoading) return <div data-testid="loading">Loading...</div>;
  return (
    <div>
      <div data-testid="authenticated">{isAuthenticated ? "yes" : "no"}</div>
      <div data-testid="customer-id">{customer?.id ?? "none"}</div>
      <div data-testid="has-token">{accessToken ? "yes" : "no"}</div>
    </div>
  );
}

// ---------------------------------------------------------------------------
// Tests
// ---------------------------------------------------------------------------

describe("AuthProvider", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    localStorage.clear();
    // Default: restore call returns 401 (no valid session)
    mockFetch.mockResolvedValue(new Response(null, { status: 401 }));
  });

  afterEach(() => {
    localStorage.clear();
  });

  it("starts unauthenticated when no stored token", async () => {
    render(
      <AuthProvider>
        <AuthConsumer />
      </AuthProvider>
    );

    await waitFor(() => {
      expect(screen.getByTestId("authenticated").textContent).toBe("no");
    });
    expect(screen.getByTestId("customer-id").textContent).toBe("none");
  });

  it("restores session from localStorage with a valid token", async () => {
    const token = makeTokenPayload(FUTURE_EXP);
    localStorage.setItem("tata_auth_token", token);
    localStorage.setItem("tata_refresh_token", "refresh-token-xyz");

    mockFetch.mockResolvedValueOnce(
      new Response(
        JSON.stringify({ id: "cust_test", name: "Test User", role: "customer" }),
        { status: 200, headers: { "Content-Type": "application/json" } }
      )
    );

    render(
      <AuthProvider>
        <AuthConsumer />
      </AuthProvider>
    );

    await waitFor(() => {
      expect(screen.getByTestId("authenticated").textContent).toBe("yes");
    });
    expect(screen.getByTestId("customer-id").textContent).toBe("cust_test");
  });

  it("clears session when stored token is expired and refresh fails", async () => {
    // Expired token (exp in the past)
    const token = makeTokenPayload(Math.floor(Date.now() / 1000) - 3600);
    localStorage.setItem("tata_auth_token", token);
    localStorage.setItem("tata_refresh_token", "bad-refresh");

    // Refresh fails
    mockFetch.mockResolvedValueOnce(new Response(null, { status: 401 }));

    render(
      <AuthProvider>
        <AuthConsumer />
      </AuthProvider>
    );

    await waitFor(() => {
      expect(screen.getByTestId("authenticated").textContent).toBe("no");
    });
    expect(localStorage.getItem("tata_auth_token")).toBeNull();
  });
});

describe("useAuth — login flow", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    localStorage.clear();
    mockFetch.mockResolvedValue(new Response(null, { status: 401 }));
  });

  function LoginConsumer() {
    const { login, verify, isAuthenticated, customer } = useAuth();
    const [devCode, setDevCode] = React.useState<string | null>(null);
    const [error, setError] = React.useState<string | null>(null);

    return (
      <div>
        <div data-testid="auth-status">{isAuthenticated ? "authed" : "anon"}</div>
        <div data-testid="customer-name">{customer?.name ?? "none"}</div>
        {devCode && <div data-testid="dev-code">{devCode}</div>}
        {error && <div data-testid="error">{error}</div>}
        <button
          data-testid="btn-login"
          onClick={() =>
            login("+91 99001 12233").then((r) => {
              if (r.dev_code) setDevCode(r.dev_code);
            }).catch((e) => setError(e.message))
          }
        >
          Login
        </button>
        <button
          data-testid="btn-verify"
          onClick={() =>
            verify("+91 99001 12233", "123456").catch((e) => setError(e.message))
          }
        >
          Verify
        </button>
      </div>
    );
  }

  it("calls /api/auth/otp/request and surfaces dev_code", async () => {
    // First call: restore (no token in localStorage) -> immediately resolved with 401
    // Second call: the login() request -> 200 with dev_code
    mockFetch
      .mockResolvedValueOnce(
        new Response(
          JSON.stringify({ sent: true, dev_code: "123456" }),
          { status: 200, headers: { "Content-Type": "application/json" } }
        )
      );

    render(
      <AuthProvider>
        <LoginConsumer />
      </AuthProvider>
    );

    // Wait for loading to settle (no stored token -> no fetch calls in restore)
    await waitFor(() =>
      expect(screen.getByTestId("auth-status").textContent).toBe("anon")
    );

    await act(async () => {
      fireEvent.click(screen.getByTestId("btn-login"));
    });

    await waitFor(() =>
      expect(screen.getByTestId("dev-code")).toBeTruthy()
    );
    expect(screen.getByTestId("dev-code").textContent).toBe("123456");
  });

  it("stores tokens and sets customer on successful verify", async () => {
    const token = makeTokenPayload(FUTURE_EXP);
    mockFetch.mockResolvedValueOnce(
      new Response(
        JSON.stringify({
          access_token: token,
          refresh_token: "refresh-abc",
          customer: { id: "cust_test", name: "Priya", role: "customer" },
        }),
        { status: 200, headers: { "Content-Type": "application/json" } }
      )
    );

    render(
      <AuthProvider>
        <LoginConsumer />
      </AuthProvider>
    );

    await waitFor(() =>
      expect(screen.getByTestId("auth-status").textContent).toBe("anon")
    );

    await act(async () => {
      fireEvent.click(screen.getByTestId("btn-verify"));
    });

    await waitFor(() =>
      expect(screen.getByTestId("auth-status").textContent).toBe("authed")
    );
    expect(screen.getByTestId("customer-name").textContent).toBe("Priya");
    expect(localStorage.getItem("tata_auth_token")).toBe(token);
  });

  it("surfaces error message on OTP failure", async () => {
    mockFetch.mockResolvedValueOnce(
      new Response(
        JSON.stringify({ detail: "Invalid OTP code" }),
        { status: 401, headers: { "Content-Type": "application/json" } }
      )
    );

    render(
      <AuthProvider>
        <LoginConsumer />
      </AuthProvider>
    );

    await waitFor(() =>
      expect(screen.getByTestId("auth-status").textContent).toBe("anon")
    );

    await act(async () => {
      fireEvent.click(screen.getByTestId("btn-verify"));
    });

    await waitFor(() =>
      expect(screen.getByTestId("error")).toBeTruthy()
    );
    // The detail message is surfaced from the API response
    expect(screen.getByTestId("error").textContent).toContain("Invalid OTP code");
  });
});

describe("ProtectedRoute", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    localStorage.clear();
    mockFetch.mockResolvedValue(new Response(null, { status: 401 }));
  });

  it("redirects to /login when not authenticated", async () => {
    render(
      <AuthProvider>
        <ProtectedRoute>
          <div data-testid="protected-content">Secret</div>
        </ProtectedRoute>
      </AuthProvider>
    );

    await waitFor(() => {
      expect(mockReplace).toHaveBeenCalledWith(
        expect.stringContaining("/login")
      );
    });
    expect(screen.queryByTestId("protected-content")).toBeNull();
  });

  it("renders children when authenticated", async () => {
    const token = makeTokenPayload(FUTURE_EXP);
    localStorage.setItem("tata_auth_token", token);
    localStorage.setItem("tata_refresh_token", "refresh-token");

    mockFetch.mockResolvedValueOnce(
      new Response(
        JSON.stringify({ id: "cust_test", name: "Test", role: "customer" }),
        { status: 200, headers: { "Content-Type": "application/json" } }
      )
    );

    render(
      <AuthProvider>
        <ProtectedRoute>
          <div data-testid="protected-content">Secret</div>
        </ProtectedRoute>
      </AuthProvider>
    );

    await waitFor(() => {
      expect(screen.getByTestId("protected-content")).toBeTruthy();
    });
  });

  it("redirects non-admin away when admin role required", async () => {
    const token = makeTokenPayload(FUTURE_EXP, "customer");
    localStorage.setItem("tata_auth_token", token);
    localStorage.setItem("tata_refresh_token", "refresh-token");

    mockFetch.mockResolvedValueOnce(
      new Response(
        JSON.stringify({ id: "cust_test", name: "Test", role: "customer" }),
        { status: 200, headers: { "Content-Type": "application/json" } }
      )
    );

    render(
      <AuthProvider>
        <ProtectedRoute role="admin">
          <div data-testid="admin-content">Admin</div>
        </ProtectedRoute>
      </AuthProvider>
    );

    // Should redirect — either to / or to login
    await waitFor(() => {
      expect(mockReplace).toHaveBeenCalled();
    });
    // Admin content must not be shown
    expect(screen.queryByTestId("admin-content")).toBeNull();
  });
});

describe("redactPhone utility", () => {
  it("masks all but last 4 digits", async () => {
    // Test the redact logic (mirrors backend logic)
    function redactPhone(phone: string): string {
      const digits = phone.replace(/\D/g, "");
      if (digits.length <= 4) return phone;
      const last4 = digits.slice(-4);
      return `•••• ${last4}`;
    }

    expect(redactPhone("+91 98765 43210")).toBe("•••• 3210");
    expect(redactPhone("9876543210")).toBe("•••• 3210");
    expect(redactPhone("+91 99001 12233")).toBe("•••• 2233");
  });
});
