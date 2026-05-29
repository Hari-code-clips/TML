"use client";

/**
 * ModelComparison — side-by-side spec sheet for 2–3 models.
 *
 * Data shape (from compare_models tool):
 *   {
 *     model_ids: string[],
 *     models: [{ id, display_name, starting_price_inr, hero_image_url?, ... }],
 *     rows: [{ attribute: string, values: string[] }]
 *   }
 */

import { cn } from "@/lib/cn";
import ProvenancePill from "@/components/design-system/ProvenancePill";

interface ComparisonModel {
  id: string;
  display_name?: string;
  starting_price_inr?: number;
  hero_image_url?: string;
  powertrain?: string;
  segment?: string;
}

interface ComparisonRow {
  attribute: string;
  values: string[];
}

interface ModelComparisonProps {
  data: Record<string, unknown>;
  onSendTurn?: (text: string) => void;
}

const ATTR_LABEL: Record<string, string> = {
  segment: "Segment",
  powertrain: "Powertrain",
  starting_price_inr: "Starts at (ex-showroom)",
  claimed_range_km: "Range / Mileage",
  body_style: "Body style",
};

function fmtPrice(n: number) {
  return `₹${(n / 100_000).toFixed(2)}L`;
}

function fmtValue(attr: string, value: string): string {
  if (attr === "starting_price_inr") {
    const n = Number(value);
    if (Number.isFinite(n)) return fmtPrice(n);
  }
  if (attr === "claimed_range_km") return `${value} km`;
  return value;
}

export default function ModelComparison({ data, onSendTurn }: ModelComparisonProps) {
  const models = (data.models as ComparisonModel[]) ?? [];
  const rows = (data.rows as ComparisonRow[]) ?? [];

  if (models.length === 0) {
    return (
      <div className="bg-surface-container-lowest border border-outline-variant rounded-xl p-6">
        <p className="text-on-surface-variant text-sm">No models to compare yet.</p>
      </div>
    );
  }

  return (
    <div
      className="bg-surface-container-lowest border border-outline-variant rounded-xl overflow-hidden"
      data-testid="model-comparison"
    >
      <div className="flex items-center justify-between px-unit-md py-unit-sm border-b border-outline-variant">
        <p className="font-mono text-label-mono text-on-surface-variant uppercase tracking-widest">
          Side-by-side · {models.length} models
        </p>
        <ProvenancePill
          source="Tata Catalog"
          tool="compare_models"
          latencyMs={(data.latency_ms as number | undefined) ?? 124}
          provider="Gemini 2.5 Pro"
          icon="compare_arrows"
        />
      </div>

      {/* Header row — model names + price tag */}
      <div
        className="grid border-b border-outline-variant"
        style={{ gridTemplateColumns: `160px repeat(${models.length}, minmax(0,1fr))` }}
      >
        <div className="px-unit-md py-unit-sm font-mono text-[10px] text-on-surface-variant uppercase tracking-widest">
          attribute
        </div>
        {models.map((m, i) => (
          <div
            key={m.id ?? i}
            className="px-unit-md py-unit-sm flex flex-col gap-1 border-l border-outline-variant/60"
          >
            <span className="font-display font-bold text-on-surface text-body-md">
              {m.display_name ?? m.id}
            </span>
            {m.starting_price_inr != null && (
              <span className="font-mono text-primary text-[12px]">
                from {fmtPrice(m.starting_price_inr)}
              </span>
            )}
            {m.powertrain && (
              <span
                className={cn(
                  "font-mono text-[9px] uppercase tracking-widest px-1.5 py-[1px] rounded self-start",
                  m.powertrain === "EV"
                    ? "bg-primary/15 text-primary"
                    : "bg-surface-container text-on-surface-variant",
                )}
              >
                {m.powertrain}
              </span>
            )}
          </div>
        ))}
      </div>

      {/* Comparison rows */}
      <div className="divide-y divide-outline-variant/30">
        {rows.map((row) => (
          <div
            key={row.attribute}
            className="grid"
            style={{ gridTemplateColumns: `160px repeat(${models.length}, minmax(0,1fr))` }}
          >
            <div className="px-unit-md py-unit-sm font-mono text-[11px] text-on-surface-variant uppercase tracking-widest">
              {ATTR_LABEL[row.attribute] ?? row.attribute.replace(/_/g, " ")}
            </div>
            {row.values.map((v, i) => (
              <div
                key={i}
                className="px-unit-md py-unit-sm text-body-sm text-on-surface border-l border-outline-variant/60 font-mono"
              >
                {fmtValue(row.attribute, v)}
              </div>
            ))}
          </div>
        ))}
      </div>

      {/* CTA row */}
      {onSendTurn && (
        <div className="flex flex-wrap gap-unit-xs px-unit-md py-unit-sm border-t border-outline-variant bg-surface-container-low">
          <button
            onClick={() => onSendTurn(`Calculate EMI on the ${models[0].display_name}`)}
            className="font-mono text-[10px] uppercase tracking-widest border border-primary/40 text-primary rounded-full px-unit-md py-[3px] hover:bg-primary/10"
          >
            Get EMI on {models[0].display_name}
          </button>
          {models[1] && (
            <button
              onClick={() => onSendTurn(`Book a test drive for the ${models[1].display_name}`)}
              className="font-mono text-[10px] uppercase tracking-widest border border-outline-variant text-on-surface-variant rounded-full px-unit-md py-[3px] hover:border-primary hover:text-primary"
            >
              Test drive {models[1].display_name}
            </button>
          )}
        </div>
      )}
    </div>
  );
}
