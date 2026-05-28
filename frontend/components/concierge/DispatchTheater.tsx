"use client";

/**
 * DispatchTheater — Visual overlay for multi-agent parallel orchestration.
 *
 * Renders when 2+ sub-agents fire simultaneously in a single turn.
 * Each agent gets a horizontal lane with: name, status icon, elapsed timer,
 * progress bar (relative to 5s full scale), and scrolling tool call list.
 *
 * Collapses into a "Synthesizing..." typewriter when all agents complete,
 * then disappears on turn.complete.
 *
 * Only rendered by ConciergeDrawer when dispatchTheater.active is true
 * and there are >= 2 agents.
 */

import React, { useEffect, useState, useRef } from "react";
import { cn } from "@/lib/cn";
import type { TheaterAgentSlot, AgentStatus } from "@/lib/store";

// ---------------------------------------------------------------------------
// Constants
// ---------------------------------------------------------------------------

/** Full-scale latency for the progress bar (ms). */
const FULL_SCALE_MS = 5000;

// ---------------------------------------------------------------------------
// Types
// ---------------------------------------------------------------------------

interface DispatchTheaterProps {
  agents: Record<string, TheaterAgentSlot>;
}

// ---------------------------------------------------------------------------
// Status palette
// ---------------------------------------------------------------------------

function statusColor(status: AgentStatus): string {
  switch (status) {
    case "running":
      return "text-primary";
    case "complete":
      return "text-status-success";
    case "partial":
      return "text-alert";
    case "failed":
      return "text-error";
    default:
      return "text-on-surface-variant";
  }
}

function statusBarColor(status: AgentStatus): string {
  switch (status) {
    case "running":
      return "bg-primary";
    case "complete":
      return "bg-status-success";
    case "partial":
      return "bg-alert";
    case "failed":
      return "bg-error";
    default:
      return "bg-outline-variant";
  }
}

function statusIcon(status: AgentStatus): string {
  switch (status) {
    case "running":
      return "autorenew";
    case "complete":
      return "check_circle";
    case "partial":
      return "pending";
    case "failed":
      return "cancel";
    default:
      return "schedule";
  }
}

// ---------------------------------------------------------------------------
// Agent lane
// ---------------------------------------------------------------------------

function AgentLane({ slot }: { slot: TheaterAgentSlot }) {
  const [elapsed, setElapsed] = useState(0);
  const timerRef = useRef<ReturnType<typeof setInterval> | null>(null);

  useEffect(() => {
    if (slot.status === "running" || slot.status === "partial") {
      timerRef.current = setInterval(() => {
        setElapsed(Date.now() - slot.startedAt);
      }, 100);
    } else {
      if (timerRef.current) clearInterval(timerRef.current);
      setElapsed(slot.completedAt ? slot.completedAt - slot.startedAt : 0);
    }
    return () => {
      if (timerRef.current) clearInterval(timerRef.current);
    };
  }, [slot.status, slot.startedAt, slot.completedAt]);

  const pct = Math.min(100, (elapsed / FULL_SCALE_MS) * 100);
  const isAnimating = slot.status === "running" || slot.status === "partial";

  return (
    <div
      className="flex flex-col gap-[4px] py-unit-sm"
      data-testid={`theater-agent-lane-${slot.name}`}
    >
      {/* Row: icon + name + elapsed */}
      <div className="flex items-center gap-unit-sm">
        <span
          className={cn(
            "material-symbols-outlined text-[15px] flex-shrink-0",
            statusColor(slot.status),
            isAnimating && "animate-spin",
          )}
          style={isAnimating ? { animationDuration: "1.2s" } : undefined}
          aria-hidden="true"
        >
          {statusIcon(slot.status)}
        </span>
        <span className="font-mono text-[11px] text-on-surface font-medium flex-1 truncate">
          {slot.name}
        </span>
        <span
          className={cn(
            "font-mono text-[10px] flex-shrink-0",
            statusColor(slot.status),
          )}
          aria-label={`${slot.name} elapsed ${elapsed} milliseconds`}
        >
          {elapsed > 0 ? `${elapsed}ms` : "—"}
        </span>
      </div>

      {/* Progress bar */}
      <div className="h-[3px] bg-surface-container-high rounded-full overflow-hidden">
        <div
          className={cn(
            "h-full rounded-full transition-all",
            statusBarColor(slot.status),
            isAnimating && "transition-none",
          )}
          style={{ width: `${pct}%` }}
        />
      </div>

      {/* Tool calls list */}
      {slot.toolCalls.length > 0 && (
        <div className="flex flex-col gap-[2px] pl-unit-sm mt-[2px]">
          {slot.toolCalls.slice(-3).map((tc, i) => (
            <div
              key={i}
              className="flex items-center gap-unit-xs"
              style={{ animation: "bubbleIn 150ms ease-out both" }}
            >
              <span
                className="w-1 h-1 rounded-full bg-primary/40 flex-shrink-0"
                aria-hidden="true"
              />
              <span className="font-mono text-[10px] text-on-surface-variant truncate">
                {tc.tool}
              </span>
              {tc.durationMs != null && (
                <span className="font-mono text-[10px] text-primary ml-auto flex-shrink-0">
                  {tc.durationMs}ms
                </span>
              )}
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

// ---------------------------------------------------------------------------
// Synthesizing indicator
// ---------------------------------------------------------------------------

function SynthesizingIndicator() {
  const [dots, setDots] = useState("");
  useEffect(() => {
    const t = setInterval(() => {
      setDots((d) => (d.length >= 3 ? "" : d + "."));
    }, 400);
    return () => clearInterval(t);
  }, []);

  return (
    <div
      className="flex items-center gap-unit-sm py-unit-sm"
      data-testid="theater-synthesizing"
    >
      <span
        className="material-symbols-outlined text-[15px] text-primary"
        aria-hidden="true"
      >
        merge
      </span>
      <span className="font-mono text-[11px] text-primary">
        Synthesizing one reply{dots}
      </span>
    </div>
  );
}

// ---------------------------------------------------------------------------
// Main component
// ---------------------------------------------------------------------------

export default function DispatchTheater({ agents }: DispatchTheaterProps) {
  const slots = Object.values(agents);

  if (slots.length < 2) return null;

  const allDone = slots.every(
    (s) =>
      s.status === "complete" || s.status === "failed" || s.status === "partial",
  );

  return (
    <div
      className={cn(
        "rounded-xl border border-primary/20 bg-surface-container-low",
        "px-unit-md py-unit-sm",
      )}
      role="status"
      aria-label="Agent dispatch theater"
      data-testid="dispatch-theater"
    >
      {/* Header */}
      <div className="flex items-center gap-unit-sm mb-unit-xs">
        <span
          className="w-1.5 h-1.5 rounded-full bg-primary animate-pulse"
          aria-hidden="true"
        />
        <span className="font-mono text-[10px] text-primary uppercase tracking-widest">
          MULTI-AGENT DISPATCH · {slots.length} LANES
        </span>
      </div>

      <div className="divide-y divide-outline-variant/30">
        {slots.map((slot) => (
          <AgentLane key={slot.name} slot={slot} />
        ))}
      </div>

      {allDone && (
        <>
          <div className="border-t border-outline-variant/30 mt-unit-xs" />
          <SynthesizingIndicator />
        </>
      )}
    </div>
  );
}
