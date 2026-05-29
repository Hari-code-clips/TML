"use client";

/**
 * TcoComparison — Total cost of ownership: EV vs ICE over N years.
 *
 * Data shape (from get_tco_comparison adapter):
 *   {
 *     ev_model, ice_alternative, years, annual_km, assumptions,
 *     ev:  { fuel_inr_per_year, service_inr_per_year, total_inr_per_year, total_inr },
 *     ice: { fuel_inr_per_year, service_inr_per_year, total_inr_per_year, total_inr },
 *     lifetime_savings_inr,
 *   }
 */

import { cn } from "@/lib/cn";
import ProvenancePill from "@/components/design-system/ProvenancePill";

interface TcoSide {
  fuel_inr_per_year: number;
  service_inr_per_year: number;
  total_inr_per_year: number;
  total_inr: number;
}

interface TcoComparisonProps {
  data: Record<string, unknown>;
  onSendTurn?: (text: string) => void;
}

function fmtINR(n: number): string {
  if (n >= 1_00_000) return `₹${(n / 1_00_000).toFixed(2)}L`;
  return `₹${n.toLocaleString("en-IN")}`;
}

export default function TcoComparison({ data, onSendTurn }: TcoComparisonProps) {
  const ev = data.ev as TcoSide | undefined;
  const ice = data.ice as TcoSide | undefined;
  const years = (data.years as number | undefined) ?? 5;
  const annualKm = (data.annual_km as number | undefined) ?? 15000;
  const savings = (data.lifetime_savings_inr as number | undefined) ?? 0;
  const evModel = (data.ev_model as string | undefined) ?? "EV";
  const iceModel = (data.ice_alternative as string | undefined) ?? "ICE alternative";

  if (!ev || !ice) {
    return (
      <div className="bg-surface-container-lowest border border-outline-variant rounded-xl p-6">
        <p className="text-on-surface-variant text-sm">TCO comparison unavailable.</p>
      </div>
    );
  }

  // Bar width helper — scale to the larger of the two totals.
  const maxTotal = Math.max(ev.total_inr, ice.total_inr);
  const pct = (n: number) => `${Math.round((n / maxTotal) * 100)}%`;

  const evWins = savings > 0;

  return (
    <div
      className="bg-surface-container-lowest border border-outline-variant rounded-xl overflow-hidden"
      data-testid="tco-comparison"
    >
      <div className="flex items-center justify-between px-unit-md py-unit-sm border-b border-outline-variant">
        <p className="font-mono text-label-mono text-on-surface-variant uppercase tracking-widest">
          {years}-year TCO · {annualKm.toLocaleString("en-IN")} km/yr
        </p>
        <ProvenancePill
          source="Tata Power EZ"
          tool="get_tco_comparison"
          latencyMs={(data.latency_ms as number | undefined) ?? 92}
          provider="Gemini 2.5 Pro"
          icon="trending_down"
        />
      </div>

      {/* Headline savings */}
      <div className="px-unit-md py-unit-md border-b border-outline-variant">
        <p className="font-mono text-[10px] text-on-surface-variant uppercase tracking-widest">
          {evWins ? "EV saves over ICE" : "ICE saves over EV"}
        </p>
        <p
          className={cn(
            "font-display font-extrabold text-display-md mt-1",
            evWins ? "text-status-success" : "text-error",
          )}
        >
          {fmtINR(Math.abs(savings))}
        </p>
        <p className="font-mono text-[11px] text-on-surface-variant mt-1">
          {evModel.toUpperCase()} vs {iceModel.toUpperCase()} · over {years} yrs
        </p>
      </div>

      {/* Side-by-side bars */}
      <div className="px-unit-md py-unit-md flex flex-col gap-unit-sm">
        {(
          [
            { label: "EV", side: ev, model: evModel, primary: true },
            { label: "ICE", side: ice, model: iceModel, primary: false },
          ] as const
        ).map((row) => (
          <div key={row.label} className="flex flex-col gap-1">
            <div className="flex items-center justify-between">
              <span className="font-mono text-[10px] uppercase tracking-widest text-on-surface-variant">
                {row.label} · {row.model}
              </span>
              <span className="font-mono text-body-sm text-on-surface">
                {fmtINR(row.side.total_inr)}
              </span>
            </div>
            <div className="h-2 rounded-full bg-surface-container overflow-hidden">
              <div
                className={cn(
                  "h-full rounded-full transition-all",
                  row.primary ? "bg-primary" : "bg-on-surface-variant/60",
                )}
                style={{ width: pct(row.side.total_inr) }}
              />
            </div>
            <div className="flex justify-between font-mono text-[10px] text-on-surface-variant">
              <span>fuel/elec {fmtINR(row.side.fuel_inr_per_year)}/yr</span>
              <span>service {fmtINR(row.side.service_inr_per_year)}/yr</span>
            </div>
          </div>
        ))}
      </div>

      {onSendTurn && (
        <div className="flex flex-wrap gap-unit-xs px-unit-md py-unit-sm border-t border-outline-variant bg-surface-container-low">
          <button
            onClick={() => onSendTurn(`Calculate EMI on the ${evModel}`)}
            className="font-mono text-[10px] uppercase tracking-widest border border-primary/40 text-primary rounded-full px-unit-md py-[3px] hover:bg-primary/10"
          >
            EMI on {evModel}
          </button>
          <button
            onClick={() => onSendTurn(`Book a test drive for the ${evModel}`)}
            className="font-mono text-[10px] uppercase tracking-widest border border-outline-variant text-on-surface-variant rounded-full px-unit-md py-[3px] hover:border-primary hover:text-primary"
          >
            Test drive
          </button>
        </div>
      )}
    </div>
  );
}
