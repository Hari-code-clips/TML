"use client";

/**
 * NextActionChips — the cross-sell chip row.
 *
 * Renders the 2-3 suggested follow-up actions the synthesizer attached to
 * turn.complete. Tapping a chip sends its hint_text as the next user turn,
 * so the customer can move from "I want to see the Nexon EV" → "Calculate
 * my EMI" → "Add insurance" → "Book a test drive" without typing.
 */

import { cn } from "@/lib/cn";
import type { NextAction } from "@/lib/types";

interface NextActionChipsProps {
  actions: NextAction[];
  onPick: (hintText: string) => void;
  disabled?: boolean;
}

export default function NextActionChips({
  actions,
  onPick,
  disabled = false,
}: NextActionChipsProps) {
  if (!actions || actions.length === 0) return null;

  return (
    <div
      role="group"
      aria-label="Suggested next actions"
      data-testid="next-action-chips"
      className="flex flex-wrap items-center gap-unit-xs"
    >
      {actions.map((action) => (
        <button
          key={action.label + action.hint_text}
          type="button"
          onClick={() => onPick(action.hint_text)}
          disabled={disabled}
          data-testid="next-action-chip"
          className={cn(
            "px-unit-md py-[6px] rounded-full",
            "font-mono text-label-mono uppercase tracking-wider",
            "border border-primary/40 bg-primary-container/50 text-on-primary-container",
            "hover:bg-primary-container hover:border-primary",
            "focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2 outline-none",
            "transition-colors duration-150",
            disabled && "opacity-50 cursor-not-allowed",
          )}
        >
          {action.label}
        </button>
      ))}
    </div>
  );
}
