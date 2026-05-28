"use client";

/**
 * TranscriptBubble — dark command-center conversation bubble.
 *
 * Concierge: bg-surface-container-low, 10px radius, left-aligned.
 * User: bg-primary-container text-on-primary-container, 10px radius, right-aligned.
 * Timestamp shown below each bubble in mono style.
 */

import { cn } from "@/lib/cn";

type Role = "concierge" | "user";

interface TranscriptBubbleProps {
  role: Role;
  streaming?: boolean;
  children: React.ReactNode;
}

function formatTime(): string {
  const now = new Date();
  return now.toLocaleTimeString("en-IN", { hour: "2-digit", minute: "2-digit", hour12: true });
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
        "flex flex-col gap-[3px]",
        isUser ? "items-end" : "items-start",
        "animate-[bubbleIn_240ms_ease-out]",
      )}
    >
      <div
        className={cn(
          "max-w-[90%] px-unit-md py-[10px] font-body text-body-sm",
          isUser
            ? "bg-primary-container text-on-primary-container"
            : "bg-surface-container-low text-on-surface",
        )}
        style={{
          borderRadius: isUser ? "10px 10px 2px 10px" : "10px 10px 10px 2px",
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
      {/* Timestamp */}
      {!streaming && (
        <span className="font-mono text-[10px] text-on-surface-variant px-1">
          {formatTime()}
        </span>
      )}
    </div>
  );
}
