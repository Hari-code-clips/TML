"use client";

/**
 * PersonaSwitcher — jury/demo aid for switching between test customers.
 *
 * Visible only when:
 *   - authenticated as admin, OR
 *   - ?demo=true query param is present
 *
 * Calls POST /api/admin/demo/persona to get a short-lived JWT and then
 * switches the auth context to that customer.
 */

import { useState } from "react";
import { useAuth } from "@/lib/auth";

const BACKEND_URL =
  process.env.NEXT_PUBLIC_BACKEND_URL ?? "http://localhost:8000";

const PERSONAS = [
  { id: "cust_priya_002", name: "Priya", description: "Prospect · Bangalore" },
  { id: "cust_arjun_001", name: "Arjun", description: "Nexon EV owner · Hyderabad" },
  { id: "cust_vikram_003", name: "Vikram", description: "Nexon EV owner · Hyderabad" },
];

export default function PersonaSwitcher() {
  const { customer, isAuthenticated, accessToken, switchPersona } = useAuth();
  const [open, setOpen] = useState(false);
  const [loading, setLoading] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  // Read ?demo=true from URL if we're in the browser — avoids SSR issues
  const isDemoMode =
    typeof window !== "undefined" &&
    new URLSearchParams(window.location.search).get("demo") === "true";
  const isAdmin = customer?.role === "admin";

  // Only show to admins or in demo mode
  if (!isAuthenticated && !isDemoMode) return null;
  if (!isAdmin && !isDemoMode) return null;

  const handleSwitch = async (personaId: string) => {
    setLoading(personaId);
    setError(null);
    try {
      const res = await fetch(
        `${BACKEND_URL}/api/admin/demo/persona?customer_id=${encodeURIComponent(personaId)}`,
        {
          method: "POST",
          headers: {
            Authorization: accessToken ? `Bearer ${accessToken}` : "",
          },
        }
      );
      if (!res.ok) {
        const err = await res.json().catch(() => ({}));
        throw new Error(
          (err as { detail?: string }).detail ?? `Failed (${res.status})`
        );
      }
      const data: {
        access_token: string;
        customer_id: string;
        customer_name: string;
        role: string;
      } = await res.json();

      switchPersona(data.access_token, {
        id: data.customer_id,
        name: data.customer_name,
        role: data.role as "customer" | "admin",
      });
      setOpen(false);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Switch failed");
    } finally {
      setLoading(null);
    }
  };

  return (
    <div className="relative" data-testid="persona-switcher">
      <button
        onClick={() => setOpen((v) => !v)}
        className="flex items-center gap-1 px-3 py-1 rounded border border-outline-variant bg-surface-container text-on-surface-variant hover:border-primary hover:text-primary transition-colors text-sm font-mono"
        aria-expanded={open}
        aria-haspopup="listbox"
        data-testid="persona-switcher-btn"
      >
        <span className="material-symbols-outlined text-[14px]">switch_account</span>
        <span className="hidden sm:inline">Persona</span>
      </button>

      {open && (
        <div
          className="absolute right-0 top-full mt-1 w-64 bg-surface-container border border-outline-variant rounded-xl shadow-xl z-50 p-2"
          role="listbox"
          aria-label="Switch persona"
        >
          <p className="font-mono text-[10px] text-on-surface-variant uppercase tracking-widest px-2 py-1 mb-1">
            Demo Persona
          </p>
          {error && (
            <p className="text-status-error text-xs px-2 py-1">{error}</p>
          )}
          {PERSONAS.map((p) => (
            <button
              key={p.id}
              role="option"
              aria-selected={customer?.id === p.id}
              onClick={() => handleSwitch(p.id)}
              disabled={loading === p.id}
              className="w-full text-left px-3 py-2 rounded-lg hover:bg-surface-container-high transition-colors flex items-center gap-2"
              data-testid={`persona-option-${p.id}`}
            >
              <div className="w-7 h-7 rounded-full bg-primary/20 flex items-center justify-center flex-shrink-0">
                <span className="font-bold text-primary text-xs">
                  {p.name[0]}
                </span>
              </div>
              <div className="min-w-0">
                <p className="text-on-surface text-sm font-medium truncate">
                  {p.name}
                  {customer?.id === p.id && (
                    <span className="ml-1 text-primary text-[10px]">(active)</span>
                  )}
                </p>
                <p className="font-mono text-[10px] text-on-surface-variant truncate">
                  {p.description}
                </p>
              </div>
              {loading === p.id && (
                <div className="ml-auto w-3 h-3 border border-primary border-t-transparent rounded-full animate-spin" />
              )}
            </button>
          ))}
        </div>
      )}
    </div>
  );
}
