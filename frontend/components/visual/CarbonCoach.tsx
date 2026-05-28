"use client";

/**
 * CarbonCoach — CO2 savings + tree visualization.
 * visual_hint: "carbon_coach"
 */

interface Props {
  data: Record<string, unknown>;
}

export default function CarbonCoach({ data }: Props) {
  const saved = (data.co2_kg_saved as number) ?? 0;
  const trees = (data.trees_equivalent as number) ?? 0;
  const distance = (data.distance_km as number) ?? 0;
  const period = (data.period_days as number) ?? 30;
  const shareUrl = data.share_url as string | null;
  const iceCo2 = (data.ice_co2_kg as number) ?? 0;
  const evCo2 = (data.ev_co2_kg as number) ?? 0;

  const treeCount = Math.max(1, Math.round(trees));

  return (
    <div className="space-y-3">
      <p className="font-heading text-title-sm text-on-surface">Carbon Impact</p>

      {/* Hero metric */}
      <div className="bg-emerald-50 border border-emerald-200 rounded-xl p-4 text-center space-y-1">
        <p className="text-label-sm text-emerald-600 uppercase tracking-wide">CO2 Saved</p>
        <p className="font-bold text-4xl text-emerald-700">{saved.toFixed(1)}</p>
        <p className="text-emerald-600 font-medium">kilograms</p>
        <p className="text-body-sm text-emerald-500">Last {period} days · {distance.toLocaleString()} km driven</p>
      </div>

      {/* Tree visualization */}
      <div className="bg-surface-container rounded-xl p-4 space-y-2">
        <p className="text-label-sm text-on-surface-variant">Equivalent to planting</p>
        <div className="flex items-baseline gap-2">
          <span className="text-3xl">{Array.from({ length: Math.min(treeCount, 5) }, () => "🌳").join("")}</span>
          <span className="font-bold text-2xl text-on-surface">{trees.toFixed(1)}</span>
          <span className="text-on-surface-variant">tree{trees !== 1 ? "s" : ""}</span>
        </div>
      </div>

      {/* Comparison */}
      <div className="bg-surface-container rounded-xl p-3 space-y-2">
        <p className="text-label-sm font-semibold text-on-surface-variant uppercase tracking-wide">
          vs Equivalent ICE
        </p>
        <div className="flex justify-between text-body-sm">
          <span className="text-on-surface-variant">ICE emissions</span>
          <span className="text-red-500 font-medium">{iceCo2.toFixed(1)} kg CO2</span>
        </div>
        <div className="flex justify-between text-body-sm">
          <span className="text-on-surface-variant">Your EV emissions</span>
          <span className="text-emerald-600 font-medium">{evCo2.toFixed(1)} kg CO2</span>
        </div>
      </div>

      {shareUrl && (
        <a
          href={shareUrl}
          target="_blank"
          rel="noopener noreferrer"
          className="block w-full text-center py-2 bg-emerald-500 text-white rounded-xl font-semibold text-body-sm"
        >
          Share My Impact
        </a>
      )}
    </div>
  );
}
