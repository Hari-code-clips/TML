"use client";

/**
 * VisualPayloadPlaceholder — fallback card for unimplemented payload types.
 * Shows the payload type name as title, raw JSON for debugging.
 */

import { cn } from "@/lib/cn";
import type { VisualPayload } from "@/lib/types";

interface VisualPayloadPlaceholderProps {
  payload: VisualPayload;
}

export default function VisualPayloadPlaceholder({
  payload,
}: VisualPayloadPlaceholderProps) {
  return (
    <div
      className={cn(
        "bg-surface-container-lowest border border-outline-variant rounded-lg p-unit-lg",
      )}
    >
      <p className="font-mono text-label-mono text-on-surface-variant uppercase tracking-wider mb-unit-sm">
        Visual · {payload.type}
      </p>
      <p className="font-body text-body-sm text-on-surface-variant">
        This visual component is coming in a future milestone.
      </p>
    </div>
  );
}
