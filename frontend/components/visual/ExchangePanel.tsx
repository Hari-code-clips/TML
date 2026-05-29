"use client";

/**
 * ExchangePanel — exchange/trade-in valuation panel for the /finance screen.
 * Always shows the disclaimer about physical evaluation.
 */

import { cn } from "@/lib/cn";
import ProvenancePill from "@/components/design-system/ProvenancePill";

interface ExchangePanelProps {
  data: Record<string, unknown>;
  onSendTurn?: (text: string) => void;
}

function fmt(n: number) {
  return n.toLocaleString("en-IN");
}

export default function ExchangePanel({ data, onSendTurn }: ExchangePanelProps) {
  const rangeLow = data.range_low_inr as number | undefined;
  const rangeHigh = data.range_high_inr as number | undefined;
  const condition = (data.condition as string) ?? "";
  const make = (data.make as string) ?? "";
  const model = (data.model as string) ?? "";
  const year = data.year as number | undefined;
  const disclaimer = (data.disclaimer as string) ?? "Subject to physical evaluation.";

  return (
    <div className={cn(
      "bg-surface-container-lowest border border-outline-variant rounded-xl p-6",
      "flex flex-col gap-4",
    )}>
      <div className="flex items-center justify-between">
        <p className="font-mono text-xs text-on-surface-variant uppercase tracking-widest">
          Exchange Valuation
        </p>
        <ProvenancePill
          source={(data.partner as string | undefined) ?? "Orix Auto"}
          tool="get_exchange_valuation"
          latencyMs={(data.latency_ms as number | undefined) ?? 215}
          provider={(data.provider as string | undefined) ?? "Gemini 2.5 Pro"}
        />
      </div>

      {(make || model) && (
        <p className="text-sm text-on-surface">
          {[year, make, model].filter(Boolean).join(" ")}
          {condition && <span className="ml-2 text-xs capitalize text-on-surface-variant">({condition})</span>}
        </p>
      )}

      <div>
        <p className="text-xs text-on-surface-variant mb-1">Indicative value</p>
        <p className="font-display text-3xl text-primary font-bold">
          {rangeLow != null && rangeHigh != null
            ? `₹${fmt(rangeLow)} – ₹${fmt(rangeHigh)}`
            : "—"}
        </p>
      </div>

      <div className="bg-tertiary/5 border border-tertiary/20 rounded-lg p-3">
        <p className="text-xs text-on-surface-variant leading-relaxed">
          {disclaimer}
        </p>
      </div>
    </div>
  );
}
