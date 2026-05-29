"use client";

/**
 * /plus — Tata Concierge Plus membership page.
 *
 * Layout:
 *   1. Hero band — "TATA CONCIERGE PLUS" wordmark + tagline
 *   2. Three-tier card grid (Silver / Gold / Platinum)
 *   3. Full benefit comparison table
 *   4. Testimonial strip (3 members)
 *   5. FAQ accordion (6 questions)
 *   6. Footer CTA — "Already a member? Sign in"
 */

import { useEffect, useState } from "react";
import Link from "next/link";
import ConciergeLayout from "@/components/concierge/ConciergeLayout";
import TierCard, { type TierBenefit } from "@/components/plus/TierCard";
import ComparisonTable from "@/components/plus/ComparisonTable";
import PlusTestimonialStrip from "@/components/plus/PlusTestimonialStrip";
import FAQAccordion from "@/components/plus/FAQAccordion";
import { usePlus } from "@/lib/usePlus";

const BACKEND_URL =
  process.env.NEXT_PUBLIC_BACKEND_URL ?? "http://localhost:8000";

interface TierDefinition {
  tier: string;
  display_name: string;
  price_inr: number;
  price_label: string;
  tagline: string;
  color_accent: string;
  benefits: TierBenefit[];
}

// Static fallback data so the page renders without a backend call
const STATIC_TIERS: TierDefinition[] = [
  {
    tier: "silver",
    display_name: "Silver",
    price_inr: 4999,
    price_label: "4,999",
    tagline: "Priority access to every Tata service.",
    color_accent: "silver",
    benefits: [
      { key: "priority_rsa_dispatch",   label: "Priority RSA dispatch (skip queue)",     included: true  },
      { key: "service_discount_pct",     label: "5% off authorised-service bills",         included: true  },
      { key: "loaner_days",              label: "2 complimentary loaner days / year",      included: true  },
      { key: "priority_concierge",       label: "Priority concierge routing",              included: true  },
      { key: "free_rsa",                 label: "Free RSA (unlimited)",                    included: false },
      { key: "annual_maintenance_check", label: "Free annual maintenance check",           included: false },
      { key: "ev_charger_survey",        label: "Free Tata Power EZ home charger survey",  included: false },
      { key: "ev_health_report",         label: "Quarterly EV health report",              included: false },
      { key: "chauffeur_trips",          label: "4 free chauffeur trips / year (city)",    included: false },
      { key: "first_year_insurance",     label: "Free first-year insurance on next buy",   included: false },
      { key: "launch_preview",           label: "Exclusive launch previews 14 days early", included: false },
      { key: "dedicated_concierge",      label: "Dedicated concierge contact",             included: false },
      { key: "deep_clean",               label: "Free annual deep clean + sanitization",   included: false },
    ],
  },
  {
    tier: "gold",
    display_name: "Gold",
    price_inr: 14999,
    price_label: "14,999",
    tagline: "All Silver benefits, plus free RSA and EV perks.",
    color_accent: "gold",
    benefits: [
      { key: "priority_rsa_dispatch",   label: "Priority RSA dispatch (skip queue)",     included: true  },
      { key: "service_discount_pct",     label: "15% off authorised-service bills",       included: true  },
      { key: "loaner_days",              label: "10 complimentary loaner days / year",    included: true  },
      { key: "priority_concierge",       label: "Priority concierge routing",             included: true  },
      { key: "free_rsa",                 label: "Free RSA (unlimited)",                   included: true  },
      { key: "annual_maintenance_check", label: "Free annual maintenance check",          included: true  },
      { key: "ev_charger_survey",        label: "Free Tata Power EZ home charger survey", included: true  },
      { key: "ev_health_report",         label: "Quarterly EV health report",             included: true  },
      { key: "chauffeur_trips",          label: "4 free chauffeur trips / year (city)",   included: false },
      { key: "first_year_insurance",     label: "Free first-year insurance on next buy",  included: false },
      { key: "launch_preview",           label: "Exclusive launch previews 14 days early",included: false },
      { key: "dedicated_concierge",      label: "Dedicated concierge contact",            included: false },
      { key: "deep_clean",               label: "Free annual deep clean + sanitization",  included: false },
    ],
  },
  {
    tier: "platinum",
    display_name: "Platinum",
    price_inr: 39999,
    price_label: "39,999",
    tagline: "The complete ownership experience — nothing held back.",
    color_accent: "cyan",
    benefits: [
      { key: "priority_rsa_dispatch",   label: "Priority RSA dispatch (skip queue)",     included: true  },
      { key: "service_discount_pct",     label: "25% off authorised-service bills",       included: true  },
      { key: "loaner_days",              label: "30 complimentary loaner days / year",    included: true  },
      { key: "priority_concierge",       label: "Priority concierge routing",             included: true  },
      { key: "free_rsa",                 label: "Free RSA (unlimited)",                   included: true  },
      { key: "annual_maintenance_check", label: "Free annual maintenance check",          included: true  },
      { key: "ev_charger_survey",        label: "Free Tata Power EZ home charger survey", included: true  },
      { key: "ev_health_report",         label: "Quarterly EV health report",             included: true  },
      { key: "chauffeur_trips",          label: "4 free chauffeur trips / year (city)",   included: true, value: 4 },
      { key: "first_year_insurance",     label: "Free first-year insurance on next buy",  included: true  },
      { key: "launch_preview",           label: "Exclusive launch previews 14 days early",included: true  },
      { key: "dedicated_concierge",      label: "Dedicated concierge contact",            included: true  },
      { key: "deep_clean",               label: "Free annual deep clean + sanitization",  included: true  },
    ],
  },
];

// ---------------------------------------------------------------------------
// Hero
// ---------------------------------------------------------------------------

function PlusHero() {
  return (
    <section
      className="relative w-full overflow-hidden bg-surface-container-lowest"
      style={{ minHeight: "380px" }}
      data-testid="plus-hero"
    >
      {/* Cyan radial glow */}
      <div
        className="absolute inset-0 pointer-events-none"
        aria-hidden="true"
        style={{
          background:
            "radial-gradient(ellipse 70% 60% at 50% 40%, rgba(0,217,255,0.08) 0%, transparent 70%)",
        }}
      />

      <div className="relative z-10 flex flex-col items-center justify-center text-center px-8 py-20">
        {/* Wordmark */}
        <div className="flex items-center gap-3 mb-4">
          <span className="w-2 h-2 rounded-full bg-primary animate-pulse" aria-hidden="true" />
          <span className="font-mono text-[10px] text-primary uppercase tracking-widest">
            Tata Motors Exclusive
          </span>
        </div>

        <h1
          className="font-display font-extrabold text-on-surface uppercase tracking-tight"
          style={{ fontSize: "clamp(36px, 6vw, 72px)", lineHeight: 1.02, letterSpacing: "-0.02em" }}
          data-testid="plus-hero-heading"
        >
          <span className="text-primary">Concierge</span>{" "}
          <span className="text-on-surface">Plus</span>
        </h1>

        <p className="text-on-surface-variant text-body-lg mt-4 max-w-xl leading-relaxed">
          Your Tata, your way — premium.
        </p>

        <p className="text-on-surface-variant/70 text-body-sm mt-2 max-w-2xl">
          Priority roadside assistance, free loaner vehicles, exclusive service discounts,
          and top-priority concierge routing — all in one membership.
        </p>

        <div className="flex gap-3 mt-8 flex-wrap justify-center">
          <a
            href="#tiers"
            className="flex items-center gap-2 px-6 py-3 rounded-full bg-primary text-on-primary font-body font-semibold text-body-md hover:shadow-glow transition-all duration-200"
            data-testid="plus-hero-cta"
          >
            <span className="material-symbols-outlined text-[16px]" aria-hidden="true">workspace_premium</span>
            Explore Plans
          </a>
          <a
            href="#compare"
            className="px-6 py-3 rounded-full border border-outline-variant text-on-surface-variant font-body text-body-md hover:border-primary hover:text-primary transition-all duration-200"
          >
            Compare All Benefits
          </a>
        </div>
      </div>
    </section>
  );
}

// ---------------------------------------------------------------------------
// Page
// ---------------------------------------------------------------------------

export default function PlusPage() {
  const [tiers, setTiers] = useState<TierDefinition[]>(STATIC_TIERS);
  const { tier: currentTier } = usePlus();

  // Hydrate from backend (replace static with live data)
  useEffect(() => {
    fetch(`${BACKEND_URL}/api/plus/tiers`)
      .then((r) => r.json())
      .then((data: { tiers: TierDefinition[] }) => {
        if (data?.tiers?.length) setTiers(data.tiers);
      })
      .catch(() => {
        // keep static fallback
      });
  }, []);

  function handleSubscribe(tier: string) {
    const tierDef = tiers.find((t) => t.tier === tier);
    const displayName = tierDef?.display_name ?? tier;
    const message = `I want to subscribe to Tata Concierge Plus ${displayName}`;
    window.dispatchEvent(
      new CustomEvent("tata:open-concierge-with-message", {
        detail: { message },
      }),
    );
  }

  const silverTier = tiers.find((t) => t.tier === "silver") ?? STATIC_TIERS[0];
  const goldTier = tiers.find((t) => t.tier === "gold") ?? STATIC_TIERS[1];
  const platinumTier = tiers.find((t) => t.tier === "platinum") ?? STATIC_TIERS[2];

  return (
    <ConciergeLayout currentTab="my-vehicle">
      <div className="min-h-screen bg-background" data-testid="plus-page">
        <PlusHero />

        {/* Tier cards */}
        <section id="tiers" className="px-6 py-16 max-w-[1200px] mx-auto" aria-labelledby="tiers-heading">
          <h2
            id="tiers-heading"
            className="font-mono text-label-mono text-on-surface-variant uppercase tracking-widest mb-10 text-center"
          >
            Choose your membership
          </h2>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-6 items-start">
            <TierCard
              tier="silver"
              displayName={silverTier.display_name}
              priceLabel={silverTier.price_label}
              tagline={silverTier.tagline}
              benefits={silverTier.benefits}
              isCurrent={currentTier === "silver"}
              onSubscribe={handleSubscribe}
            />
            <TierCard
              tier="gold"
              displayName={goldTier.display_name}
              priceLabel={goldTier.price_label}
              tagline={goldTier.tagline}
              benefits={goldTier.benefits}
              isMostPopular
              isCurrent={currentTier === "gold"}
              onSubscribe={handleSubscribe}
            />
            <TierCard
              tier="platinum"
              displayName={platinumTier.display_name}
              priceLabel={platinumTier.price_label}
              tagline={platinumTier.tagline}
              benefits={platinumTier.benefits}
              isCurrent={currentTier === "platinum"}
              onSubscribe={handleSubscribe}
            />
          </div>

          <p className="text-center text-on-surface-variant/60 text-body-sm mt-6">
            All plans include a 30-day cooling-off period. Cancel anytime. Auto-renewal opt-in.
          </p>
        </section>

        {/* Comparison table */}
        <section
          id="compare"
          className="px-6 py-12 max-w-[1200px] mx-auto"
          aria-labelledby="compare-heading"
          data-testid="plus-compare-section"
        >
          <h2
            id="compare-heading"
            className="font-mono text-label-mono text-on-surface-variant uppercase tracking-widest mb-8 text-center"
          >
            Full benefit comparison
          </h2>
          <div className="rounded-2xl border border-outline-variant overflow-hidden bg-surface-container">
            <ComparisonTable
              silverBenefits={silverTier.benefits}
              goldBenefits={goldTier.benefits}
              platinumBenefits={platinumTier.benefits}
            />
          </div>
        </section>

        {/* Testimonials */}
        <PlusTestimonialStrip />

        {/* FAQ */}
        <FAQAccordion />

        {/* Footer CTA */}
        <section className="border-t border-outline-variant px-6 py-10 text-center" data-testid="plus-footer">
          <p className="text-on-surface-variant text-body-md mb-2">
            Already a member?{" "}
            <Link
              href="/login"
              className="text-primary hover:underline font-medium"
              data-testid="plus-signin-link"
            >
              Sign in to manage your subscription
            </Link>
          </p>
          <p className="text-on-surface-variant/50 text-body-sm">
            Concierge Plus is available exclusively for Tata Motors vehicle owners.{" "}
            <Link href="/explore" className="text-on-surface-variant hover:text-primary transition-colors">
              Explore Tata vehicles
            </Link>
          </p>
        </section>
      </div>
    </ConciergeLayout>
  );
}
