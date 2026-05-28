/**
 * Typed REST API client for the Tata Motors Sales Concierge backend.
 * All functions read NEXT_PUBLIC_BACKEND_URL from the environment.
 */

import type { Session, Turn } from "./types";

const BACKEND_URL =
  process.env.NEXT_PUBLIC_BACKEND_URL ?? "http://localhost:8000";

// ---------------------------------------------------------------------------
// Sessions
// ---------------------------------------------------------------------------

export async function createSession(opts?: {
  customer_id?: string;
}): Promise<{ id: string; customer_id: string | null; started_at: string }> {
  const response = await fetch(`${BACKEND_URL}/api/sessions`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(opts ?? {}),
  });

  if (!response.ok) {
    throw new Error(`createSession failed: HTTP ${response.status}`);
  }

  return response.json();
}

export async function getSession(
  sessionId: string,
): Promise<{ id: string; turns: Turn[] }> {
  const response = await fetch(`${BACKEND_URL}/api/sessions/${sessionId}`, {
    method: "GET",
    headers: { Accept: "application/json" },
  });

  if (!response.ok) {
    throw new Error(`getSession failed: HTTP ${response.status}`);
  }

  return response.json();
}

export async function endSession(sessionId: string): Promise<void> {
  const response = await fetch(`${BACKEND_URL}/api/sessions/${sessionId}`, {
    method: "DELETE",
  });

  if (!response.ok) {
    throw new Error(`endSession failed: HTTP ${response.status}`);
  }
}

// ---------------------------------------------------------------------------
// Gated confirmations
// ---------------------------------------------------------------------------

export async function confirmGated(
  sessionId: string,
  payload: { token: string; tool: string; args: object },
): Promise<{ confirmed: boolean; result: object }> {
  const response = await fetch(
    `${BACKEND_URL}/api/sessions/${sessionId}/confirm`,
    {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload),
    },
  );

  if (!response.ok) {
    throw new Error(`confirmGated failed: HTTP ${response.status}`);
  }

  return response.json();
}
