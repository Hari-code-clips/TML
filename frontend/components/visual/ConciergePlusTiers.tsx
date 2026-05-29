"use client";

/**
 * ConciergePlusTiers — visual payload renderer for concierge_plus_tiers type.
 * Renders the 3-tier comparison directly in the concierge chat visual panel.
 */

import Link from "next/link";

interface TierData {
  tier: string;
  display_name: string;
  price_label: string;
  tagline: string;
  benefits?: Array<{ key: string; label: string; included: boolean }>;
  recommended?: boolean;
}

interface ConciergePlusTiersProps {
  data: Record<string, unknown>;
  onSendTurn?: (text: string) => void;
}

const TIER_STYLES: Record<string, { border: string; accent: string; glow: string }> = {
  silver:   { border: "border-[#C0C0C0]/40", accent: "#C0C0C0", glow: "" },
  gold:     { border: "border-[#F0B100]/50", accent: "#F0B100", glow: "shadow-[0_0_16px_0_rgba(240,177,0,0.15)]" },
  platinum: { border: "border-primary/50",   accent: "#00D9FF", glow: "shadow-[0_0_16px_0_rgba(0,217,255,0.15)]" },
};

function TierMiniCard({
  tier,
  onSubscribe,
}: {
  tier: TierData;
  onSubscribe?: (t: string) => void;
}) {
  const style = TIER_STYLES[tier.tier] ?? TIER_STYLES.silver;
  const topBenefits = (tier.benefits ?? []).filter((b) => b.included).slice(0, 4);

  return (
    <div
      className={`rounded-xl border p-4 flex flex-col gap-3 bg-surface-container-low ${style.border} ${style.glow}`}
      data-testid={`plus-tiers-card-${tier.tier}`}
    >
      <div>
        <p className="font-mono text-[9px] uppercase tracking-widest" style={{ color: style.accent }}>
          Concierge Plus
        </p>
        <p className="font-display font-bold text-on-surface">{tier.display_name}</p>
        <p className="font-mono font-semibold text-lg" style={{ color: style.accent }}>
          &#8377;{tier.price_label}
          <span className="text-on-surface-variant text-xs font-normal ml-1">/year</span>
        </p>
      </div>
      <ul className="flex flex-col gap-1">
        {topBenefits.map((b) => (
          <li key={b.key} className="flex items-start gap-1.5">
            <span className="material-symbols-outlined text-[12px] text-status-success mt-0.5" aria-hidden="true">
              check_circle
            </span>
            <span className="text-on-surface-variant text-[11px]">{b.label}</span>
          </li>
        ))}
      </ul>
      <button
        onClick={() => onSubscribe?.(tier.tier)}
        className="w-full py-2 rounded-lg font-mono text-[10px] uppercase tracking-widest transition-all"
        style={{
          borderWidth: "1px",
          borderStyle: "solid",
          borderColor: style.accent,
          color: style.accent,
        }}
        data-testid={`plus-tiers-subscribe-${tier.tier}`}
      >
        Subscribe
      </button>
    </div>
  );
}

export default function ConciergePlusTiers({ data, onSendTurn }: ConciergePlusTiersProps) {
  const tiers = (data.tiers ?? [data.tier].filter(Boolean)) as TierData[];
  const recommendedTier = data.recommended_tier as string | undefined;

  function handleSubscribe(tier: string) {
    const tierName = tiers.find((t) => t.tier === tier)?.display_name ?? tier;
    onSendTurn?.(`I want to subscribe to Tata Concierge Plus ${tierName}`);
  }

  return (
    <div className="flex flex-col gap-4" data-testid="visual-concierge-plus-tiers">
      {/* Header */}
      <div className="flex items-center justify-between">
        <div>
          <p className="font-mono text-[10px] uppercase tracking-widest text-primary">Tata Concierge Plus</p>
          <p className="font-display font-bold text-on-surface text-headline-sm">Choose your membership</p>
        </div>
        <Link
          href="/plus"
          className="font-mono text-[9px] uppercase tracking-widest text-on-surface-variant hover:text-primary transition-colors"
          data-testid="plus-tiers-view-all-link"
        >
          Full details
        </Link>
      </div>

      {/* Tier cards */}
      <div className="grid grid-cols-1 gap-3">
        {tiers.map((tier) => (
          <TierMiniCard
            key={tier.tier}
            tier={{
              ...tier,
              recommended: tier.tier === recommendedTier,
            }}
            onSubscribe={handleSubscribe}
          />
        ))}
      </div>

      <p className="text-on-surface-variant/60 text-[11px] text-center">
        30-day cooling-off period. Cancel anytime.
      </p>
    </div>
  );
}
