"use client";

/**
 * NextActionChips — cyan-outlined quick-action chip row.
 * Matches screenshot 11.19.59: "Range & Charging" "Safety Features" "Test Drive"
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
            "font-mono text-label-mono tracking-wider",
            "border border-primary text-primary bg-primary/10",
            "hover:bg-primary hover:text-on-primary",
            "focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2 outline-none",
            "transition-colors duration-150",
            disabled && "opacity-40 cursor-not-allowed pointer-events-none",
          )}
        >
          {action.label}
        </button>
      ))}
    </div>
  );
}
