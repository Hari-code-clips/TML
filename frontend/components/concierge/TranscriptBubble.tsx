"use client";

/**
 * TranscriptBubble — dark command-center conversation bubble.
 *
 * Concierge: bg-surface-container-low, 10px radius, left-aligned.
 * User: bg-primary-container text-on-primary-container, 10px radius, right-aligned.
 * Timestamp shown below each bubble in mono style.
 *
 * Phase H.4: accepts optional `media` ReactNode rendered above the text.
 */

import { cn } from "@/lib/cn";

type Role = "concierge" | "user";

interface TranscriptBubbleProps {
  role: Role;
  streaming?: boolean;
  /** Optional media to render above the text content inside the bubble. */
  media?: React.ReactNode;
  children: React.ReactNode;
}

function formatTime(): string {
  const now = new Date();
  return now.toLocaleTimeString("en-IN", { hour: "2-digit", minute: "2-digit", hour12: true });
}

export default function TranscriptBubble({
  role,
  streaming = false,
  media,
  children,
}: TranscriptBubbleProps) {
  const isUser = role === "user";

  return (
    <div
      className={cn(
        "flex flex-col gap-[3px]",
        isUser ? "items-end" : "items-start",
        "animate-[bubbleIn_240ms_ease-out]",
      )}
    >
      <div
        className={cn(
          "max-w-[90%] font-body text-body-sm overflow-hidden",
          isUser
            ? "bg-primary-container text-on-primary-container"
            : "bg-surface-container-low text-on-surface",
        )}
        style={{
          borderRadius: isUser ? "10px 10px 2px 10px" : "10px 10px 10px 2px",
        }}
      >
        {/* Phase H.4 — inline media above text (no padding, fills width) */}
        {media && !isUser && (
          <div className="w-full" data-testid="bubble-inline-media">
            {media}
          </div>
        )}

        {/* Text content */}
        <div className={cn("px-unit-md py-[10px]", media && !isUser && "pt-unit-sm")}>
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
      </div>
      {/* Timestamp */}
      {!streaming && (
        <span className="font-mono text-[10px] text-on-surface-variant px-1">
          {formatTime()}
        </span>
      )}
    </div>
  );
}
