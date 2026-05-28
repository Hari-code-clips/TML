"use client";

/**
 * LoyaltyCard — tier badge + progress bar + benefits.
 * visual_hint: "loyalty_card"
 */

interface Props {
  data: Record<string, unknown>;
}

const TIER_COLORS: Record<string, { bg: string; text: string; border: string }> = {
  bronze: { bg: "bg-amber-100", text: "text-amber-700", border: "border-amber-300" },
  silver: { bg: "bg-slate-100", text: "text-slate-600", border: "border-slate-300" },
  gold: { bg: "bg-yellow-100", text: "text-yellow-700", border: "border-yellow-400" },
  platinum: { bg: "bg-violet-100", text: "text-violet-700", border: "border-violet-300" },
};

const TIER_ORDER = ["bronze", "silver", "gold", "platinum"];

export default function LoyaltyCard({ data }: Props) {
  const tier = ((data.tier as string) ?? "bronze").toLowerCase();
  const points = (data.points as number) ?? 0;
  const nextTierAt = data.next_tier_at as number | null;
  const toNext = (data.points_to_next_tier as number) ?? 0;
  const benefits = (data.benefits_unlocked as string[]) ?? [];

  const colors = TIER_COLORS[tier] ?? TIER_COLORS.bronze;
  const currentIdx = TIER_ORDER.indexOf(tier);
  const nextTierName = TIER_ORDER[currentIdx + 1] ?? null;

  const pct = nextTierAt ? Math.min(100, (points / nextTierAt) * 100) : 100;

  return (
    <div className="space-y-3">
      {/* Tier badge */}
      <div className={`rounded-xl p-4 border ${colors.bg} ${colors.border} space-y-2`}>
        <div className="flex items-center justify-between">
          <div>
            <p className="text-[11px] font-semibold uppercase tracking-widest text-on-surface-variant">
              Tata Neu Loyalty
            </p>
            <p className={`font-bold text-2xl capitalize ${colors.text}`}>{tier}</p>
          </div>
          <div className="text-right">
            <p className="text-[11px] text-on-surface-variant">Points</p>
            <p className={`font-bold text-xl ${colors.text}`}>{points.toLocaleString()}</p>
          </div>
        </div>

        {/* Progress bar */}
        {nextTierName && (
          <div>
            <div className="w-full bg-white/60 rounded-full h-2">
              <div
                className={`h-2 rounded-full ${colors.text.replace("text-", "bg-")}`}
                style={{ width: `${pct}%` }}
              />
            </div>
            <p className="text-[11px] text-on-surface-variant mt-1">
              {toNext.toLocaleString()} more points to {nextTierName.charAt(0).toUpperCase() + nextTierName.slice(1)}
            </p>
          </div>
        )}
        {!nextTierName && (
          <p className={`text-[11px] font-semibold ${colors.text}`}>
            Maximum tier — exclusive Platinum benefits unlocked!
          </p>
        )}
      </div>

      {/* Benefits */}
      {benefits.length > 0 && (
        <div className="bg-surface-container rounded-xl p-3 space-y-1">
          <p className="text-label-sm font-semibold text-on-surface-variant uppercase tracking-wide mb-2">
            Your Benefits
          </p>
          {benefits.map((b, i) => (
            <div key={i} className="flex items-start gap-2 text-body-sm text-on-surface">
              <span className="text-emerald-500 flex-shrink-0">✓</span>
              <span>{b}</span>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
