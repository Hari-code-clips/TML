"use client";

/**
 * TypingIndicator — 3-dot pulse animation.
 * UI.md §3.2: text-primary, used while waiting for a sub-agent.
 * Uses pure CSS animation with staggered delays.
 */

export default function TypingIndicator() {
  return (
    <div
      className="flex items-center gap-[6px] px-unit-md py-unit-sm bg-surface-container-low border border-outline-variant self-start"
      style={{ borderRadius: "10px 10px 10px 2px" }}
      aria-label="Concierge is typing"
      role="status"
    >
      {[0, 1, 2].map((i) => (
        <span
          key={i}
          className="block w-2 h-2 rounded-full bg-primary"
          style={{
            animation: `typingPulse 1.2s ease-in-out ${i * 0.2}s infinite`,
          }}
          aria-hidden="true"
        />
      ))}
      <style>{`
        @keyframes typingPulse {
          0%, 80%, 100% { opacity: 0.25; transform: scale(0.85); }
          40%            { opacity: 1;    transform: scale(1); }
        }
        @keyframes bubbleIn {
          from { opacity: 0; transform: translateY(4px); }
          to   { opacity: 1; transform: translateY(0); }
        }
        @keyframes caretBlink {
          0%, 100% { opacity: 1; }
          50%      { opacity: 0; }
        }
      `}</style>
    </div>
  );
}
