"use client";

/**
 * InsurancePanel — insurance quote panel for the /finance screen.
 * Shows IDV, premium, add-ons, insurer.
 */

import { cn } from "@/lib/cn";
import ProvenancePill from "@/components/design-system/ProvenancePill";

interface InsurancePanelProps {
  data: Record<string, unknown>;
  onSendTurn?: (text: string) => void;
}

function fmt(n: number) {
  return n.toLocaleString("en-IN");
}

export default function InsurancePanel({ data, onSendTurn }: InsurancePanelProps) {
  const idvInr = data.idv_inr as number | undefined;
  const premiumInr = data.premium_inr as number | undefined;
  const addOns = (data.add_ons as Array<{ name: string; price_inr: number }>) ?? [];
  const insurer = (data.insurer as string) ?? "Tata AIG";
  const latencyMs = (data.latency_ms as number | undefined) ?? 98;
  const provider = (data.provider as string | undefined) ?? "Gemini 2.5 Pro";

  return (
    <div className={cn(
      "bg-surface-container-lowest border border-outline-variant rounded-xl p-6",
      "flex flex-col gap-4",
    )}>
      <p className="font-mono text-xs text-on-surface-variant uppercase tracking-widest">
        Insurance via {insurer}
      </p>

      <div>
        <p className="font-display text-4xl text-primary font-bold">
          {premiumInr != null ? `₹${fmt(premiumInr)}/yr` : "—"}
        </p>
        <p className="text-xs text-on-surface-variant mt-1 flex items-center gap-2">
          <span>{idvInr != null ? `IDV: ₹${fmt(idvInr)}` : ""}</span>
          <ProvenancePill source={insurer} tool="get_insurance_quote" latencyMs={latencyMs} provider={provider} />
        </p>
      </div>

      {addOns.length > 0 && (
        <div className="border-t border-outline-variant pt-3 flex flex-col gap-1">
          <p className="text-xs text-on-surface-variant uppercase tracking-wider font-mono mb-1">
            Add-ons
          </p>
          {addOns.map((ao) => (
            <div key={ao.name} className="flex justify-between text-sm">
              <span className="text-on-surface capitalize">{ao.name.replace(/_/g, " ")}</span>
              <span className="font-mono text-on-surface-variant">+₹{fmt(ao.price_inr)}</span>
            </div>
          ))}
        </div>
      )}

      {onSendTurn && (
        <button
          onClick={() => onSendTurn("Get insurance binder from Tata AIG")}
          className="mt-2 w-full rounded-lg border border-primary text-primary text-sm py-2 hover:bg-primary/5 transition-colors"
        >
          Get insurance binder
        </button>
      )}
    </div>
  );
}
