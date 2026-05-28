"use client";

/**
 * GatedActionPrompt — slide-up overlay shown when a gated action is pending.
 * UI.md §4.2, ARCHITECTURE.md §4.1.
 *
 * Confirm → calls confirmGated(), clears pending state, re-sends the turn.
 * Cancel  → clears pending state, no action taken.
 */

import { useState } from "react";
import { confirmGated } from "@/lib/api";
import { useConversationStore } from "@/lib/store";
import type { GatedAction } from "@/lib/types";
import { cn } from "@/lib/cn";

interface GatedActionPromptProps {
  action: GatedAction;
  sessionId: string;
  onConfirmed: (token: string) => void;
}

export default function GatedActionPrompt({
  action,
  sessionId,
  onConfirmed,
}: GatedActionPromptProps) {
  const { clearPendingGated } = useConversationStore();
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function handleConfirm() {
    setLoading(true);
    setError(null);
    try {
      await confirmGated(sessionId, {
        token: action.token,
        tool: action.tool,
        args: {},
      });
      clearPendingGated();
      onConfirmed(action.token);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Confirmation failed");
    } finally {
      setLoading(false);
    }
  }

  function handleCancel() {
    clearPendingGated();
  }

  return (
    <div
      className="rounded-lg border border-outline-variant bg-surface-container-lowest p-unit-lg"
      style={{
        animation: "slideUp 200ms ease-out",
      }}
      role="dialog"
      aria-modal="true"
      aria-label={`Confirm: ${action.summary}`}
    >
      <style>{`
        @keyframes slideUp {
          from { opacity: 0; transform: translateY(8px); }
          to   { opacity: 1; transform: translateY(0); }
        }
      `}</style>

      <p className="font-body text-body-md text-on-surface font-medium mb-unit-sm">
        Action Required
      </p>
      <p className="font-body text-body-md text-on-surface mb-unit-md">
        {action.summary}
      </p>

      {error && (
        <p className="font-body text-body-sm text-error mb-unit-sm">{error}</p>
      )}

      <div className="flex gap-unit-sm">
        <button
          onClick={handleConfirm}
          disabled={loading}
          className={cn(
            "flex-1 px-unit-md py-unit-sm rounded",
            "bg-primary text-on-primary font-body text-body-md font-medium",
            "transition-opacity duration-200",
            "focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2 outline-none",
            loading && "opacity-60 cursor-not-allowed",
          )}
        >
          {loading ? "Confirming…" : "Confirm"}
        </button>
        <button
          onClick={handleCancel}
          disabled={loading}
          className={cn(
            "flex-1 px-unit-md py-unit-sm rounded",
            "border border-outline-variant text-primary font-body text-body-md",
            "transition-colors duration-200",
            "focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2 outline-none",
            loading && "opacity-60 cursor-not-allowed",
          )}
        >
          Cancel
        </button>
      </div>
    </div>
  );
}
