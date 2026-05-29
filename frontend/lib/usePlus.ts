/**
 * usePlus — fetches the authenticated customer's Concierge Plus subscription.
 *
 * Returns { tier, status, expiresAt, remainingBenefits, isPlus } and refreshes
 * once on mount (no polling — the data changes infrequently).
 */

"use client";

import { useCallback, useEffect, useState } from "react";
import { useAuth } from "./auth";

const BACKEND_URL =
  process.env.NEXT_PUBLIC_BACKEND_URL ?? "http://localhost:8000";

export interface RemainingBenefits {
  tier: string;
  loaner_days_remaining: number;
  chauffeur_trips_remaining: number;
  service_discount_pct: number;
  free_rsa: boolean;
  priority_routing: boolean;
}

export interface PlusState {
  tier: "silver" | "gold" | "platinum" | null;
  status: string | null;
  startedAt: string | null;
  expiresAt: string | null;
  amountPaidInr: number | null;
  remainingBenefits: RemainingBenefits | null;
  isPlus: boolean;
  isLoading: boolean;
  error: string | null;
  refresh: () => void;
}

export function usePlus(): PlusState {
  const { isAuthenticated, accessToken } = useAuth();
  const [state, setState] = useState<Omit<PlusState, "refresh">>({
    tier: null,
    status: null,
    startedAt: null,
    expiresAt: null,
    amountPaidInr: null,
    remainingBenefits: null,
    isPlus: false,
    isLoading: false,
    error: null,
  });

  const fetch_ = useCallback(async () => {
    if (!isAuthenticated || !accessToken) {
      setState((s) => ({ ...s, tier: null, isPlus: false, isLoading: false }));
      return;
    }

    setState((s) => ({ ...s, isLoading: true, error: null }));

    try {
      const res = await fetch(`${BACKEND_URL}/api/plus/me`, {
        headers: { Authorization: `Bearer ${accessToken}` },
      });

      if (!res.ok) {
        setState((s) => ({ ...s, isLoading: false, error: `HTTP ${res.status}` }));
        return;
      }

      const data = await res.json();

      setState({
        tier: data.tier ?? null,
        status: data.status ?? null,
        startedAt: data.started_at ?? null,
        expiresAt: data.expires_at ?? null,
        amountPaidInr: data.amount_paid_inr ?? null,
        remainingBenefits: data.remaining_benefits ?? null,
        isPlus: data.subscribed === true,
        isLoading: false,
        error: null,
      });
    } catch (err) {
      setState((s) => ({
        ...s,
        isLoading: false,
        error: err instanceof Error ? err.message : "Unknown error",
      }));
    }
  }, [isAuthenticated, accessToken]);

  useEffect(() => {
    void fetch_();
  }, [fetch_]);

  return { ...state, refresh: fetch_ };
}
