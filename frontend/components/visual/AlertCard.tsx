"use client";

/**
 * AlertCard — generic alert/warning card for emergency and system alerts.
 */

import { cn } from "@/lib/cn";

interface AlertCardProps {
  title: string;
  message: string;
  severity?: "info" | "warning" | "critical";
  action?: { label: string; onClick: () => void };
}

export default function AlertCard({
  title,
  message,
  severity = "info",
  action,
}: AlertCardProps) {
  const colors = {
    info: "border-primary/30 bg-primary/5 text-primary",
    warning: "border-yellow-400/30 bg-yellow-50 text-yellow-700",
    critical: "border-tertiary/50 bg-tertiary/5 text-tertiary",
  };

  return (
    <div className={cn(
      "rounded-xl border p-4 flex gap-3",
      colors[severity],
    )}>
      <div className="flex-1 min-w-0">
        <p className="font-semibold text-sm">{title}</p>
        <p className="text-sm mt-0.5 opacity-80">{message}</p>
      </div>
      {action && (
        <button
          onClick={action.onClick}
          className="flex-shrink-0 text-xs border rounded px-2 py-1 border-current hover:opacity-80 transition-opacity"
        >
          {action.label}
        </button>
      )}
    </div>
  );
}
