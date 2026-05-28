"use client";

/**
 * VoiceButton — floating microphone button, bottom-right.
 * UI.md §3.2.
 *
 * States:
 *   idle:       bg-primary, white mic icon.
 *   listening:  bg-primary-container + pulsating outer ring.
 *   processing: rotating border segment.
 */

import { cn } from "@/lib/cn";
import MaterialIcon from "@/components/design-system/MaterialIcon";

type VoiceButtonState = "idle" | "listening" | "processing";

interface VoiceButtonProps {
  state: VoiceButtonState;
  onToggle: () => void;
  /** When true, renders as a compact inline button (not fixed-position floating). */
  inline?: boolean;
}

const ARIA_LABELS: Record<VoiceButtonState, string> = {
  idle: "Start voice input",
  listening: "Stop voice input",
  processing: "Processing",
};

export default function VoiceButton({ state, onToggle, inline = false }: VoiceButtonProps) {
  if (inline) {
    return (
      <button
        onClick={onToggle}
        disabled={state === "processing"}
        aria-label={ARIA_LABELS[state]}
        aria-pressed={state === "listening"}
        className={cn(
          "w-10 h-10 rounded-full flex items-center justify-center transition-colors duration-200",
          "focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2 outline-none",
          state === "idle" && "bg-primary",
          state === "listening" && "bg-primary-container",
          state === "processing" && "bg-primary opacity-80 cursor-not-allowed",
        )}
      >
        {state === "processing" ? (
          <span
            className="w-4 h-4 rounded-full border-2 border-white border-t-primary-fixed-dim"
            style={{ animation: "spin 0.8s linear infinite" }}
            aria-hidden="true"
          />
        ) : (
          <MaterialIcon
            name={state === "listening" ? "stop" : "mic"}
            className={cn("text-[18px] select-none", state === "listening" ? "text-primary" : "text-on-primary")}
            aria-hidden="true"
          />
        )}
      </button>
    );
  }

  return (
    <div className="fixed bottom-6 right-6 z-50" aria-live="polite">
      {/* Pulsating ring (listening only) */}
      {state === "listening" && (
        <span
          className="absolute inset-0 rounded-full bg-primary-fixed-dim"
          style={{
            animation: "voicePulse 1.8s ease-in-out infinite",
          }}
          aria-hidden="true"
        />
      )}

      <button
        onClick={onToggle}
        disabled={state === "processing"}
        aria-label={ARIA_LABELS[state]}
        aria-pressed={state === "listening"}
        className={cn(
          // Size — 64px desktop, 56px mobile
          "w-16 h-16 sm:w-16 sm:h-16 rounded-full",
          "flex items-center justify-center",
          "relative z-10",
          "transition-colors duration-200",
          // Elevation: one allowed soft shadow (UI.md §2.4)
          "shadow-float",
          // Focus ring (accessibility)
          "focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2",
          "outline-none",
          // State-specific styles
          state === "idle" && "bg-primary",
          state === "listening" && "bg-primary-container",
          state === "processing" &&
            "bg-primary opacity-80 cursor-not-allowed",
        )}
      >
        {state === "processing" ? (
          <span
            className="w-6 h-6 rounded-full border-2 border-white border-t-primary-fixed-dim"
            style={{ animation: "spin 0.8s linear infinite" }}
            aria-hidden="true"
          />
        ) : (
          <MaterialIcon
            name={state === "listening" ? "stop" : "mic"}
            className="text-on-primary text-[24px] select-none"
            aria-hidden="true"
          />
        )}
      </button>

      <style>{`
        @keyframes voicePulse {
          0%, 100% { transform: scale(1);    opacity: 0.6; }
          50%       { transform: scale(1.35); opacity: 0; }
        }
        @keyframes spin {
          to { transform: rotate(360deg); }
        }
      `}</style>
    </div>
  );
}
