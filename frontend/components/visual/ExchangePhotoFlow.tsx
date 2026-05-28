"use client";

/**
 * ExchangePhotoFlow — photo upload flow + AI valuation result.
 * visual_hint: "exchange_panel" (Phase D)
 */

interface Props {
  data: Record<string, unknown>;
}

function SeverityBadge({ condition }: { condition: string }) {
  const colors: Record<string, string> = {
    excellent: "bg-emerald-100 text-emerald-700",
    good: "bg-blue-100 text-blue-700",
    fair: "bg-amber-100 text-amber-700",
    poor: "bg-red-100 text-red-700",
  };
  const cls = colors[condition.toLowerCase()] ?? "bg-surface-container text-on-surface-variant";
  return (
    <span className={`text-[11px] font-semibold px-2 py-0.5 rounded-full ${cls}`}>
      {condition.charAt(0).toUpperCase() + condition.slice(1)}
    </span>
  );
}

export default function ExchangePhotoFlow({ data }: Props) {
  const pa = (data.photo_analysis as Record<string, unknown> | null) ?? {};
  const val = (data.valuation as Record<string, unknown> | null) ?? {};

  const make = pa.make as string | null;
  const model = pa.model as string | null;
  const year = pa.year_estimate as number | null;
  const condition = pa.condition as string | null;
  const condScore = pa.condition_score as number | null;

  const low = val.price_range_low as number | null;
  const high = val.price_range_high as number | null;
  const disclaimer = val.disclaimer as string | null;

  const formatLakh = (n: number) => `₹${(n / 100_000).toFixed(1)}L`;

  return (
    <div className="space-y-3">
      <p className="font-heading text-title-sm text-on-surface">Exchange Valuation</p>

      {/* Photo analysis */}
      {(make || model) && (
        <div className="bg-surface-container rounded-xl p-3 space-y-2">
          <p className="text-label-sm font-semibold text-on-surface-variant uppercase tracking-wide">
            AI Vehicle Analysis
          </p>
          <div className="flex items-center gap-3">
            <div>
              <p className="font-semibold text-on-surface">
                {year} {make} {model}
              </p>
              {condition && (
                <div className="flex items-center gap-2 mt-1">
                  <SeverityBadge condition={condition} />
                  {condScore && (
                    <span className="text-body-sm text-on-surface-variant">
                      Score: {condScore}/100
                    </span>
                  )}
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {/* Price range */}
      {low && high && (
        <div className="bg-primary/5 border border-primary/20 rounded-xl p-4">
          <p className="text-label-sm text-on-surface-variant mb-1">Indicative Exchange Value</p>
          <p className="font-heading text-2xl font-bold text-primary">
            {formatLakh(low)} – {formatLakh(high)}
          </p>
          <p className="text-body-sm text-on-surface-variant mt-2">
            Midpoint: {formatLakh(Math.round((low + high) / 2))}
          </p>
        </div>
      )}

      {/* Disclaimer */}
      {disclaimer && (
        <p className="text-[11px] text-on-surface-variant italic leading-relaxed">
          {disclaimer}
        </p>
      )}

      <div className="bg-surface-container rounded-xl p-3 text-body-sm text-on-surface-variant">
        Schedule a physical inspection at your nearest Tata dealer for the final offer.
      </div>
    </div>
  );
}
