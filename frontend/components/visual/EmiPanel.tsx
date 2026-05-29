"use client";

/**
 * EmiPanel — full EMI panel for the /finance screen.
 * Shows EMI, rate, tenure, lender, and total payable.
 */

import { cn } from "@/lib/cn";
import ProvenancePill from "@/components/design-system/ProvenancePill";

interface EmiPanelProps {
  data: Record<string, unknown>;
  onSendTurn?: (text: string) => void;
}

function fmt(n: number) {
  return n.toLocaleString("en-IN");
}

export default function EmiPanel({ data, onSendTurn }: EmiPanelProps) {
  const emi = data.emi_inr as number | undefined;
  const ratePct = data.rate_pct as number | undefined;
  const tenureYears = data.tenure_years as number | undefined;
  const totalPayable = data.total_payable as number | undefined;
  const lender = (data.lender as string) ?? "Tata Capital";
  const rateType = (data.rate_type as string) ?? "fixed";
  const latencyMs = (data.latency_ms as number | undefined) ?? 142;
  const provider = (data.provider as string | undefined) ?? "Gemini 2.5 Pro";
  const tool = (data.tool as string | undefined) ?? "get_emi_quote";

  return (
    <div className={cn(
      "bg-surface-container-lowest border border-outline-variant rounded-xl p-6",
      "flex flex-col gap-4",
    )}>
      <div className="flex items-center justify-between">
        <p className="font-mono text-xs text-on-surface-variant uppercase tracking-widest">
          EMI via {lender}
        </p>
        <span className="text-xs bg-primary/10 text-primary rounded px-2 py-0.5 font-mono">
          {rateType.toUpperCase()}
        </span>
      </div>

      <div>
        <p className="font-display text-4xl text-primary font-bold">
          {emi != null ? `₹${fmt(emi)}/mo` : "—"}
        </p>
        <p className="text-xs text-on-surface-variant mt-1 flex items-center gap-2">
          <span>
            {ratePct != null ? `${ratePct}% p.a.` : ""}
            {tenureYears != null ? ` · ${tenureYears * 12} months` : ""}
          </span>
          <ProvenancePill source={lender} tool={tool} latencyMs={latencyMs} provider={provider} />
        </p>
      </div>

      {totalPayable != null && (
        <div className="border-t border-outline-variant pt-3">
          <div className="flex justify-between text-sm">
            <span className="text-on-surface-variant">Total payable</span>
            <span className="font-mono font-medium text-on-surface">₹{fmt(totalPayable)}</span>
          </div>
        </div>
      )}

      {onSendTurn && (
        <button
          onClick={() => onSendTurn("Apply for loan with Tata Capital")}
          className="mt-2 w-full rounded-lg border border-primary text-primary text-sm py-2 hover:bg-primary/5 transition-colors"
        >
          Apply for loan
        </button>
      )}
    </div>
  );
}
