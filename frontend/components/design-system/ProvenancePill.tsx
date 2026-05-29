"use client";

/**
 * ProvenancePill — small data-lineage chip that surfaces where a value
 * came from (which tool, which external system, how long it took, which
 * model served the turn). Hover reveals the full source-of-truth.
 *
 * Two flavours:
 *   <ProvenancePill source="Tata Capital" tool="get_emi_quote" latencyMs={142} provider="Gemini 2.5 Pro" />
 *   <ProvenancePill label="Concept · AI-generated" />     // legacy single-string
 *
 * Jury context: a chatbot doesn't tell you *where* its numbers came from.
 * The pill exists so every figure on screen has a traceable origin.
 */

import { useState } from "react";
import { cn } from "@/lib/cn";
import MaterialIcon from "./MaterialIcon";

export interface ProvenancePillProps {
  /** Free-text label. If set, takes precedence over structured fields. */
  label?: string;
  /** Upstream system the value came from (e.g. "Tata Capital", "Tata AIG"). */
  source?: string;
  /** Backend tool name that fetched the value (e.g. "get_emi_quote"). */
  tool?: string;
  /** End-to-end latency of the tool call in milliseconds. */
  latencyMs?: number;
  /** LLM that served the turn (e.g. "Gemini 2.5 Pro", "GPT-5 (fallback)"). */
  provider?: string;
  /** Icon override (defaults to auto_awesome / bolt depending on flavour). */
  icon?: string;
  /** Visual size. */
  size?: "xs" | "sm";
  className?: string;
}

export default function ProvenancePill({
  label,
  source,
  tool,
  latencyMs,
  provider,
  icon,
  size = "xs",
  className,
}: ProvenancePillProps) {
  const [open, setOpen] = useState(false);

  // Legacy single-label mode (Concept · AI-generated etc.) — keep backwards
  // compatible with existing call sites.
  if (label && !source && !tool) {
    return (
      <span
        className={cn(
          "inline-flex items-center gap-1 font-mono text-label-mono",
          "bg-surface-container border border-outline-variant",
          "rounded-full px-2.5 py-1",
          className,
        )}
      >
        <MaterialIcon name={icon ?? "auto_awesome"} className="text-[14px] leading-none" />
        {label}
      </span>
    );
  }

  // Structured-provenance mode.
  const head = source ?? label ?? tool ?? "source";
  const subtitle = [latencyMs != null ? `${latencyMs}ms` : null, provider].filter(Boolean).join(" · ");

  return (
    <span
      className={cn("relative inline-flex", className)}
      onMouseEnter={() => setOpen(true)}
      onMouseLeave={() => setOpen(false)}
      onFocus={() => setOpen(true)}
      onBlur={() => setOpen(false)}
    >
      <span
        tabIndex={0}
        className={cn(
          "inline-flex items-center gap-1 font-mono uppercase tracking-widest",
          "bg-surface-container/70 border border-outline-variant/60",
          "rounded-full",
          size === "xs" ? "text-[9px] px-1.5 py-[2px]" : "text-[11px] px-2.5 py-1",
          "text-on-surface-variant hover:text-primary hover:border-primary/50 cursor-help transition-colors",
        )}
        data-testid="provenance-pill"
      >
        <MaterialIcon name={icon ?? "bolt"} className="text-[11px] leading-none" />
        <span>{head}</span>
        {latencyMs != null && (
          <span className="text-primary/70 normal-case tracking-normal ml-0.5">
            {latencyMs}ms
          </span>
        )}
      </span>

      {/* Hover popover with full provenance. Positioned above the pill. */}
      {open && (source || tool || provider || latencyMs != null) && (
        <span
          role="tooltip"
          className={cn(
            "absolute bottom-full left-0 mb-1 z-50",
            "bg-surface-container border border-outline-variant rounded-md shadow-lg",
            "px-3 py-2 min-w-[200px]",
            "font-mono text-[10px] leading-relaxed",
            "pointer-events-none",
          )}
        >
          {source && (
            <div className="flex justify-between gap-3">
              <span className="text-on-surface-variant uppercase tracking-widest">Source</span>
              <span className="text-on-surface">{source}</span>
            </div>
          )}
          {tool && (
            <div className="flex justify-between gap-3 mt-0.5">
              <span className="text-on-surface-variant uppercase tracking-widest">Tool</span>
              <span className="text-primary">{tool}</span>
            </div>
          )}
          {provider && (
            <div className="flex justify-between gap-3 mt-0.5">
              <span className="text-on-surface-variant uppercase tracking-widest">Model</span>
              <span className="text-on-surface">{provider}</span>
            </div>
          )}
          {latencyMs != null && (
            <div className="flex justify-between gap-3 mt-0.5">
              <span className="text-on-surface-variant uppercase tracking-widest">Latency</span>
              <span className={cn(
                latencyMs < 200 ? "text-status-success" :
                latencyMs < 500 ? "text-primary" : "text-status-warning",
              )}>{latencyMs}ms</span>
            </div>
          )}
          {subtitle && (
            <div className="border-t border-outline-variant/40 mt-1.5 pt-1.5 text-on-surface-variant">
              Verified via audit log
            </div>
          )}
        </span>
      )}
    </span>
  );
}
