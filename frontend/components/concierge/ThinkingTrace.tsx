"use client";

/**
 * ThinkingTrace — Collapsible reasoning trace shown under a concierge bubble.
 *
 * Default collapsed: "▸ Thinking (N steps) — Agent1 · Agent2"
 * Expanded: per-agent grouped bullets with fade-in animation.
 * Each bullet fades in with 200ms opacity animation (streaming feel).
 */

import { useState } from "react";
import { cn } from "@/lib/cn";

interface ThinkingTraceProps {
  /** agent_name → array of reasoning bullets */
  agents: Record<string, string[]>;
  /** True while the turn is still streaming (shows a spinner per agent) */
  isStreaming?: boolean;
}

export default function ThinkingTrace({
  agents,
  isStreaming = false,
}: ThinkingTraceProps) {
  const [expanded, setExpanded] = useState(false);

  const agentNames = Object.keys(agents);
  const totalBullets = Object.values(agents).reduce((sum, arr) => sum + arr.length, 0);

  // Nothing to show
  if (agentNames.length === 0 || totalBullets === 0) return null;

  const agentSummary = agentNames
    .map((n) => n.replace(/_/g, " ").replace(/\b\w/g, (c) => c.toUpperCase()))
    .join(" · ");

  return (
    <div
      className="mt-[4px] max-w-[90%] self-start"
      data-testid="thinking-trace"
    >
      {/* Toggle button */}
      <button
        type="button"
        onClick={() => setExpanded((prev) => !prev)}
        className={cn(
          "flex items-center gap-[6px] px-[10px] py-[5px]",
          "rounded-full border border-primary/30",
          "bg-surface-container-low hover:bg-surface-container",
          "transition-colors duration-150",
        )}
        aria-expanded={expanded}
        aria-label={expanded ? "Collapse thinking trace" : "Expand thinking trace"}
        data-testid="thinking-trace-toggle"
      >
        <span
          className={cn(
            "font-mono text-[10px] text-primary transition-transform duration-150",
            expanded ? "rotate-90" : "rotate-0",
          )}
          aria-hidden="true"
        >
          &#9658;
        </span>
        <span className="font-mono text-[10px] text-primary uppercase tracking-widest">
          Thinking ({totalBullets} step{totalBullets !== 1 ? "s" : ""})
        </span>
        <span className="font-mono text-[10px] text-on-surface-variant">
          — {agentSummary}
        </span>
        {isStreaming && (
          <span
            className="w-2 h-2 rounded-full bg-primary animate-pulse ml-1"
            aria-hidden="true"
          />
        )}
      </button>

      {/* Expanded content */}
      {expanded && (
        <div
          className={cn(
            "mt-[6px] border border-outline-variant rounded-md",
            "bg-surface-container-lowest overflow-hidden",
          )}
          data-testid="thinking-trace-content"
        >
          {agentNames.map((agentName) => {
            const bullets = agents[agentName] ?? [];
            const displayName = agentName
              .replace(/_/g, " ")
              .replace(/\b\w/g, (c) => c.toUpperCase());

            return (
              <div key={agentName} className="border-b border-outline-variant last:border-b-0">
                {/* Agent header */}
                <div className="flex items-center gap-[6px] px-[10px] py-[5px] bg-surface-container">
                  <span
                    className="w-1.5 h-1.5 rounded-full bg-primary flex-shrink-0"
                    aria-hidden="true"
                  />
                  <span className="font-mono text-[10px] text-primary uppercase tracking-widest">
                    {displayName}
                  </span>
                  {isStreaming && (
                    <span
                      className="w-1.5 h-1.5 rounded-full bg-primary animate-spin ml-auto flex-shrink-0"
                      style={{ borderTopColor: "transparent" }}
                      aria-label="Agent processing"
                    />
                  )}
                </div>

                {/* Bullets */}
                <div className="px-[10px] py-[6px] flex flex-col gap-[4px]">
                  {bullets.map((bullet, idx) => (
                    <div
                      key={idx}
                      className="flex items-start gap-[6px]"
                      style={{
                        animation: "thinking-fade-in 200ms ease-out both",
                        animationDelay: `${idx * 60}ms`,
                      }}
                    >
                      <span
                        className="flex-shrink-0 w-[1ch] font-mono text-[10px] text-primary mt-[1px]"
                        aria-hidden="true"
                      >
                        ·
                      </span>
                      <span className="font-mono text-[11px] text-on-surface-variant leading-relaxed">
                        {bullet}
                      </span>
                    </div>
                  ))}
                  {bullets.length === 0 && isStreaming && (
                    <span className="font-mono text-[11px] text-on-surface-variant italic">
                      Analysing...
                    </span>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
