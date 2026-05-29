"use client";

import { cn } from "@/lib/cn";

export interface TierBenefit {
  key: string;
  label: string;
  included: boolean;
  value?: number | null;
}

export interface TierCardProps {
  tier: "silver" | "gold" | "platinum";
  displayName: string;
  priceLabel: string;
  tagline: string;
  benefits: TierBenefit[];
  isMostPopular?: boolean;
  isCurrent?: boolean;
  isSelected?: boolean;
  onSubscribe?: (tier: string) => void;
}

const TIER_STYLES: Record<
  string,
  {
    border: string;
    glow: string;
    ribbon: string;
    price: string;
    cta: string;
  }
> = {
  silver: {
    border: "border-[#C0C0C0]/50",
    glow: "",
    ribbon: "bg-[#C0C0C0]/20 text-[#C0C0C0]",
    price: "text-[#C0C0C0]",
    cta: "bg-[#C0C0C0]/20 text-[#C0C0C0] border border-[#C0C0C0]/50 hover:bg-[#C0C0C0]/30",
  },
  gold: {
    border: "border-[#F0B100]/60",
    glow: "shadow-[0_0_32px_0_rgba(240,177,0,0.18)]",
    ribbon: "bg-[#F0B100]/20 text-[#F0B100]",
    price: "text-[#F0B100]",
    cta: "bg-primary text-on-primary hover:shadow-glow",
  },
  platinum: {
    border: "border-primary/60",
    glow: "shadow-[0_0_32px_0_rgba(0,217,255,0.18)]",
    ribbon: "bg-primary/15 text-primary",
    price: "text-primary",
    cta: "bg-primary/20 text-primary border border-primary/50 hover:bg-primary/30",
  },
};

export default function TierCard({
  tier,
  displayName,
  priceLabel,
  tagline,
  benefits,
  isMostPopular = false,
  isCurrent = false,
  isSelected = false,
  onSubscribe,
}: TierCardProps) {
  const styles = TIER_STYLES[tier] ?? TIER_STYLES.silver;

  // Show first 8 benefits, highlight included ones
  const displayed = benefits.slice(0, 8);

  return (
    <div
      className={cn(
        "relative flex flex-col rounded-2xl border bg-surface-container p-6 transition-all duration-300",
        styles.border,
        styles.glow,
        isMostPopular && "scale-[1.02]",
        isSelected && "ring-2 ring-primary",
      )}
      data-testid={`plus-tier-card-${tier}`}
    >
      {/* Most popular ribbon */}
      {isMostPopular && (
        <div className="absolute -top-3 left-1/2 -translate-x-1/2">
          <span
            className={cn(
              "px-4 py-1 rounded-full font-mono text-[9px] uppercase tracking-widest font-bold",
              styles.ribbon,
              "bg-primary text-on-primary",
            )}
          >
            MOST POPULAR
          </span>
        </div>
      )}

      {/* Current member badge */}
      {isCurrent && (
        <div className="absolute -top-3 right-4">
          <span className="px-3 py-1 rounded-full bg-status-success/20 text-status-success font-mono text-[9px] uppercase tracking-widest">
            YOUR PLAN
          </span>
        </div>
      )}

      {/* Tier name */}
      <div className="mb-2">
        <span className={cn("font-mono text-[10px] uppercase tracking-widest", styles.ribbon.replace("bg-", "text-").split(" ")[0])}>
          CONCIERGE PLUS
        </span>
        <h3 className="font-display font-extrabold text-on-surface text-2xl mt-1">
          {displayName}
        </h3>
        <p className="text-on-surface-variant text-body-sm mt-1">{tagline}</p>
      </div>

      {/* Price */}
      <div className="my-4">
        <span className={cn("font-mono font-bold text-3xl", styles.price)}>
          &#8377;{priceLabel}
        </span>
        <span className="text-on-surface-variant text-body-sm ml-2">/year</span>
      </div>

      {/* Benefits list */}
      <ul className="flex flex-col gap-2 flex-1 mb-6">
        {displayed.map((b) => (
          <li key={b.key} className="flex items-start gap-2">
            <span
              className={cn(
                "mt-0.5 flex-shrink-0 text-[14px] material-symbols-outlined",
                b.included
                  ? tier === "gold"
                    ? "text-[#F0B100]"
                    : tier === "platinum"
                      ? "text-primary"
                      : "text-[#C0C0C0]"
                  : "text-on-surface-variant/30",
              )}
              aria-hidden="true"
            >
              {b.included ? "check_circle" : "remove_circle_outline"}
            </span>
            <span
              className={cn(
                "text-body-sm",
                b.included ? "text-on-surface" : "text-on-surface-variant/50",
                b.included && tier === "platinum" && b.key === "chauffeur_trips" && "text-primary font-medium",
              )}
            >
              {b.label}
            </span>
          </li>
        ))}
      </ul>

      {/* CTA */}
      <button
        onClick={() => onSubscribe?.(tier)}
        data-testid={`plus-subscribe-${tier}`}
        className={cn(
          "w-full py-3 rounded-xl font-body font-semibold text-body-md transition-all duration-200",
          styles.cta,
          isCurrent && "opacity-60 cursor-not-allowed",
        )}
        disabled={isCurrent}
      >
        {isCurrent ? "Current Plan" : `Subscribe to ${displayName}`}
      </button>
    </div>
  );
}
