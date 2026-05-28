"use client";

/**
 * BottomUtilityBar — fixed 56px bottom bar for all customer routes.
 * 4 icon buttons: Mic · Info · Library · History
 * Active item: text-primary (cyan). Inactive: text-on-surface-variant.
 *
 * Wiring (Phase H.5):
 *   Mic     → opens Concierge drawer in voice mode
 *   Info    → opens "About" modal with architecture diagram
 *   Library → navigates to /agents
 *   History → opens "Past Sessions" modal
 */

import { useCallback, useState } from "react";
import { usePathname, useRouter } from "next/navigation";
import { cn } from "@/lib/cn";

interface BottomUtilityBarProps {
  /** Called when the mic button is pressed — parent triggers voice. */
  onMicPress?: () => void;
  /** Called when the chat icon is pressed — parent opens drawer. */
  onChatPress?: () => void;
}

const ITEMS = [
  { key: "mic",     icon: "mic",          label: "Mic"     },
  { key: "info",    icon: "info",          label: "Info"    },
  { key: "library", icon: "library_books", label: "Library" },
  { key: "history", icon: "history",       label: "History" },
] as const;

type ItemKey = (typeof ITEMS)[number]["key"];

function useActiveItem(): ItemKey {
  const pathname = usePathname();
  if (pathname.startsWith("/service")) return "history";
  if (pathname.startsWith("/agents")) return "library";
  if (pathname.startsWith("/my-vehicle")) return "library";
  if (pathname.startsWith("/explore")) return "info";
  return "mic";
}

// ---------------------------------------------------------------------------
// About modal — lightweight inline modal with the architecture summary
// ---------------------------------------------------------------------------

function AboutModal({ onClose }: { onClose: () => void }) {
  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-unit-lg"
      role="dialog"
      aria-modal="true"
      aria-label="About Tata Motors Sales Concierge"
      data-testid="about-modal"
    >
      {/* Backdrop */}
      <div
        className="absolute inset-0 bg-black/70"
        onClick={onClose}
        aria-hidden="true"
      />
      {/* Panel */}
      <div className="relative z-10 bg-surface-container-lowest border border-outline-variant rounded-2xl p-unit-lg max-w-lg w-full max-h-[80vh] overflow-y-auto">
        <div className="flex items-center justify-between mb-unit-md">
          <div>
            <h2 className="font-display font-extrabold text-on-surface text-headline-sm">
              Tata Motors Sales Concierge
            </h2>
            <p className="font-mono text-[10px] text-primary uppercase tracking-widest mt-[2px]">
              26-Agent Architecture
            </p>
          </div>
          <button
            onClick={onClose}
            aria-label="Close"
            className="w-8 h-8 flex items-center justify-center rounded-full text-on-surface-variant hover:text-on-surface hover:bg-surface-container transition-colors"
          >
            <span className="material-symbols-outlined text-[18px]" aria-hidden="true">close</span>
          </button>
        </div>

        <p className="text-body-sm text-on-surface-variant leading-relaxed mb-unit-md">
          An AI-native vehicle sales and ownership platform powered by 26 specialist agents, running in parallel over a LangGraph orchestration layer.
        </p>

        {[
          { stage: "Research", agents: "Sales · EV Advisor · Lifestyle Match · Test Drive Coach · Visualizer", color: "text-primary" },
          { stage: "Purchase", agents: "Finance · Exchange Valuator · Subscription · Document Agent · Delivery Tracker", color: "text-on-secondary-container" },
          { stage: "Owner", agents: "Service · Roadside · Documents · Home Charger · Recall Watch · Warranty Watch · Carbon Coach · App Pairing · First Drive · Loaner · Accident Helper", color: "text-status-success" },
          { stage: "Loyalist", agents: "Loyalty Tier · Referral Concierge · Upgrade Concierge · Family Lifecycle", color: "text-[#F9A825]" },
        ].map(({ stage, agents, color }) => (
          <div key={stage} className="mb-unit-sm">
            <p className={cn("font-mono text-[10px] uppercase tracking-widest mb-[4px]", color)}>
              {stage}
            </p>
            <p className="font-body text-body-sm text-on-surface-variant">
              {agents}
            </p>
          </div>
        ))}

        <div className="mt-unit-md border-t border-outline-variant pt-unit-md">
          <p className="font-mono text-[10px] text-on-surface-variant uppercase tracking-widest">
            Backend: FastAPI + LangGraph · Provider: Gemini 2.5 Pro / GPT-5 · DB: PostgreSQL
          </p>
        </div>
      </div>
    </div>
  );
}

// ---------------------------------------------------------------------------
// History modal — placeholder or sessions list
// ---------------------------------------------------------------------------

function HistoryModal({ onClose }: { onClose: () => void }) {
  return (
    <div
      className="fixed inset-0 z-50 flex items-end justify-center sm:items-center p-0 sm:p-unit-lg"
      role="dialog"
      aria-modal="true"
      aria-label="Past Sessions"
      data-testid="history-modal"
    >
      <div
        className="absolute inset-0 bg-black/70"
        onClick={onClose}
        aria-hidden="true"
      />
      <div className="relative z-10 bg-surface-container-lowest border border-outline-variant rounded-t-2xl sm:rounded-2xl p-unit-lg w-full max-w-md">
        <div className="flex items-center justify-between mb-unit-md">
          <h2 className="font-display font-extrabold text-on-surface text-headline-sm">
            Past Sessions
          </h2>
          <button
            onClick={onClose}
            aria-label="Close"
            className="w-8 h-8 flex items-center justify-center rounded-full text-on-surface-variant hover:text-on-surface hover:bg-surface-container transition-colors"
          >
            <span className="material-symbols-outlined text-[18px]" aria-hidden="true">close</span>
          </button>
        </div>
        <div className="flex flex-col items-center py-unit-xl gap-unit-md">
          <span className="material-symbols-outlined text-[40px] text-on-surface-variant" aria-hidden="true">
            history
          </span>
          <p className="text-body-sm text-on-surface-variant text-center">
            Sign in to see your conversation history across sessions.
          </p>
          <a
            href="/login"
            className="px-unit-md py-unit-sm rounded-full bg-primary text-on-primary font-mono text-[10px] uppercase tracking-widest hover:shadow-glow transition-all"
            onClick={onClose}
          >
            Sign In
          </a>
        </div>
      </div>
    </div>
  );
}

// ---------------------------------------------------------------------------
// Main component
// ---------------------------------------------------------------------------

export default function BottomUtilityBar({
  onMicPress,
  onChatPress,
}: BottomUtilityBarProps) {
  const activeKey = useActiveItem();
  const router = useRouter();
  const [showAbout, setShowAbout] = useState(false);
  const [showHistory, setShowHistory] = useState(false);

  const handleClick = useCallback(
    (key: ItemKey) => {
      if (key === "mic") {
        onMicPress?.();
      } else if (key === "library") {
        router.push("/agents");
      } else if (key === "info") {
        setShowAbout(true);
      } else if (key === "history") {
        setShowHistory(true);
      } else {
        onChatPress?.();
      }
    },
    [onMicPress, onChatPress, router],
  );

  return (
    <>
      <nav
        className={cn(
          "fixed bottom-0 left-0 right-0 z-40",
          "bg-surface-container-lowest/95 backdrop-blur-sm",
          "border-t border-outline-variant/40",
          "h-14 flex items-center",
        )}
        aria-label="Utility navigation"
        data-testid="bottom-utility-bar"
      >
        <div className="w-full flex items-center justify-around px-unit-md">
          {ITEMS.map((item) => {
            const isActive = item.key === activeKey;
            return (
              <button
                key={item.key}
                aria-label={item.label}
                onClick={() => handleClick(item.key)}
                className={cn(
                  "flex flex-col items-center gap-[2px] px-unit-md py-unit-xs rounded-lg transition-colors",
                  isActive
                    ? "text-primary"
                    : "text-on-surface-variant hover:text-on-surface",
                )}
                data-testid={`bottom-bar-${item.key}`}
              >
                <span className="material-symbols-outlined text-[22px]" aria-hidden="true">
                  {item.icon}
                </span>
                <span className="text-[10px] font-mono tracking-wider uppercase leading-none">
                  {item.label}
                </span>
              </button>
            );
          })}
        </div>
      </nav>

      {showAbout && <AboutModal onClose={() => setShowAbout(false)} />}
      {showHistory && <HistoryModal onClose={() => setShowHistory(false)} />}
    </>
  );
}
