"use client";

/**
 * TranscriptBubble — conversation bubble for concierge and user turns.
 * UI.md §3.2.
 *
 * Concierge: bg-surface-container-low, rounded 10px 10px 10px 2px.
 * User: bg-surface-container, rounded 10px 10px 2px 10px.
 * Streaming variant: shows a blinking caret ▍ after the text.
 */

import { cn } from "@/lib/cn";

type Role = "concierge" | "user";

interface TranscriptBubbleProps {
  role: Role;
  streaming?: boolean;
  children: React.ReactNode;
}

export default function TranscriptBubble({
  role,
  streaming = false,
  children,
}: TranscriptBubbleProps) {
  const isUser = role === "user";

  return (
    <div
      className={cn(
        "max-w-[640px] px-unit-md py-unit-sm font-body text-body-md text-on-surface",
        // Entry animation: fade + upward slide
        "animate-[bubbleIn_240ms_ease-out]",
        isUser ? "self-end" : "self-start",
        isUser
          ? "bg-surface-container"
          : "bg-surface-container-low",
      )}
      style={{
        borderRadius: isUser
          ? "10px 10px 2px 10px"
          : "10px 10px 10px 2px",
        border: "1px solid",
        borderColor: "var(--tw-border-outline-variant, #c1c7d3)",
      }}
    >
      {children}
      {streaming && (
        <span
          className="inline-block w-[1ch] animate-[caretBlink_0.8s_ease-in-out_infinite] ml-[1px] text-primary"
          aria-hidden="true"
        >
          ▍
        </span>
      )}
    </div>
  );
}
