"use client";

/**
 * /explore — Tata Motors model lineup landing page.
 *
 * Layout (top to bottom):
 *   1. Brand hero strip — full-bleed Curvv EV image + CTAs
 *   2. Horizontal model pill carousel (16 models, sticky)
 *   3. Featured model spotlight (3 cards)
 *   4. Full 16-model grid
 *   5. Welcome / Events strip
 *   6. Footer
 */

import Image from "next/image";
import { useRef, useCallback, useState, useEffect } from "react";
import { useRouter } from "next/navigation";
import ConciergeLayout from "@/components/concierge/ConciergeLayout";
import VisualPayloadRenderer from "@/components/visual/VisualPayloadRenderer";
import { useConversationStore } from "@/lib/store";
import { useAuth } from "@/lib/auth";
import PersonaSwitcher from "@/components/admin/PersonaSwitcher";
import { usePlus } from "@/lib/usePlus";
import { HERO_BACKDROP_NEUTRAL } from "@/lib/model-colors";

// Scene7 hero URL builder. `fit=crop` breaks several Tata Scene7 presets
// (e.g. $T3x4-S$, $HC-264-129-D$) with 403, so we omit it. `fmt=avif-alpha`
// is honoured by all verified presets.
function scene7Url(key: string, preset: string = "$BA-1920-925-D$"): string {
  return `https://s7ap1.scene7.com/is/image/tatamotors/${key}?${preset}&fmt=avif-alpha`;
}

// Top-of-page hero — `curvv-ev` is the verified key (curvv-ev-01 returns 403).
const HERO_SRC = scene7Url("curvv-ev");

// ---------------------------------------------------------------------------
// Model catalog — 16 models
// ---------------------------------------------------------------------------

interface ModelEntry {
  id: string;
  label: string;
  tagline: string;
  powertrain: "EV" | "ICE";
  price: number;
  heroKey: string;
}

// Hero keys verified HTTP 200 against
//   https://s7ap1.scene7.com/is/image/tatamotors/<key>?$BA-1920-925-D$
// Sourced from data/catalog_scraped.json — do NOT invent keys here.
//
// Ex-showroom starting prices in whole rupees (so 1289000 → ₹12.89L), cross-
// verified against cars.tatamotors.com / ev.tatamotors.com and CarDekho on
// 2026-05-29. Harrier ICE uses the Nitro Crimson side-profile banner — NOT
// `1920x925-h-s` (the Hyperion marketing poster) — so the framing stays
// consistent across the Featured row.
const MODELS: ModelEntry[] = [
  { id: "sierra",       label: "Sierra",      tagline: "The legend returns.",            powertrain: "ICE", price: 1149000, heroKey: "sierra-new-web" },
  // `1920x925-harrier-nitro-crimson` was the right key on 2026-05-28, but
  // Tata swapped that asset server-side to a Hyperion marketing poster.
  // `nitro-crimson-navigation` still serves a clean side-profile on white.
  { id: "harrier_ice",  label: "Harrier",     tagline: "We are Warriors, We are Harriers.", powertrain: "ICE", price: 1289000, heroKey: "nitro-crimson-navigation" },
  { id: "harrier_ev",   label: "Harrier.ev",  tagline: "Power. Reimagined.",             powertrain: "EV",  price: 2149000, heroKey: "harrier-ev-nav" },
  { id: "safari",       label: "Safari",      tagline: "Reclaim your life.",             powertrain: "ICE", price: 1329000, heroKey: "safari-red-dark-navigation" },
  { id: "nexon_ice",    label: "Nexon",       tagline: "It's #WayAhead.",                powertrain: "ICE", price: 736000,  heroKey: "navigation-2" },
  { id: "nexon_ev",     label: "Nexon.ev",    tagline: "Drive Better Tomorrow.",         powertrain: "EV",  price: 1249000, heroKey: "oxide" },
  { id: "punch_ice",    label: "Punch",       tagline: "The no-compromise SUV.",         powertrain: "ICE", price: 564000,  heroKey: "d-home-new-punch-banner-new" },
  { id: "punch_ev",     label: "Punch.ev",    tagline: "Empowered Mobility.",            powertrain: "EV",  price: 969000,  heroKey: "punch-ev-fearlessyellow-new" },
  { id: "curvv_ice",    label: "Curvv",       tagline: "Where SUV muscle meets coupé finesse.", powertrain: "ICE", price: 970000,  heroKey: "home-banner-without-price" },
  { id: "curvv_ev",     label: "Curvv.ev",    tagline: "Drive the Curvv.",               powertrain: "EV",  price: 1699000, heroKey: "curvv-ev" },
  { id: "altroz",       label: "Altroz",      tagline: "Feel Special.",                  powertrain: "ICE", price: 629000,  heroKey: "altroz-homepage-banner-desktop" },
  { id: "tiago_ice",    label: "Tiago",       tagline: "It's Seriously fun.",            powertrain: "ICE", price: 469000,  heroKey: "mysticseadt" },
  { id: "tiago_ev",     label: "Tiago.ev",    tagline: "It's Effortless.",               powertrain: "EV",  price: 699000,  heroKey: "tiago-ev-xz-tropical-mist" },
  { id: "tigor_ice",    label: "Tigor",       tagline: "Sedan for the Stars.",           powertrain: "ICE", price: 555000,  heroKey: "navigation-4" },
  { id: "tigor_ev",     label: "Tigor.ev",    tagline: "Drive Effortless.",              powertrain: "EV",  price: 1249000, heroKey: "tigor-ve-xz-magnetic-red" },
  { id: "xpres",        label: "XPRES",       tagline: "Built for Fleet.",               powertrain: "ICE", price: 559000,  heroKey: "new-xpres-banner-desktop" },
];

const FEATURED: ModelEntry[] = [
  MODELS.find((m) => m.id === "curvv_ev")!,
  MODELS.find((m) => m.id === "nexon_ev")!,
  MODELS.find((m) => m.id === "harrier_ice")!,
];

const FEATURED_LABELS = ["EV Spotlight", "Best Selling", "What's New"];

// Indian lakh = 1,00,000 rupees. The old version divided by 10,00,000 in
// the first branch which rendered ₹16.99L as "₹1.70L" — the source of the
// "prices are very much wrong" complaint. Always divide by one lakh.
function formatPrice(p: number): string {
  const lakhs = p / 100_000;
  if (lakhs >= 100) return `₹${(lakhs / 100).toFixed(2)}Cr`;
  if (lakhs >= 1)   return `₹${lakhs.toFixed(2)}L`;
  return `₹${p.toLocaleString("en-IN")}`;
}

// ---------------------------------------------------------------------------
// Hero section
// ---------------------------------------------------------------------------

function ExploreHero({
  onCtaClick,
  onExploreClick,
}: {
  onCtaClick: () => void;
  onExploreClick: () => void;
}) {
  return (
    <section
      className="relative w-full overflow-hidden"
      style={{ minHeight: "80vh" }}
      aria-labelledby="explore-hero-heading"
    >
      <div className="absolute inset-0">
        <Image
          src={HERO_SRC}
          alt="Tata Curvv EV — flagship electric SUV Coupe"
          fill
          unoptimized
          priority
          className="object-cover object-center"
          onError={(e) => {
            (e.currentTarget as HTMLImageElement).style.display = "none";
          }}
        />
        <div
          className="absolute inset-0"
          style={{
            background:
              "linear-gradient(to right, rgba(10,15,18,0.92) 42%, rgba(10,15,18,0.25) 100%), linear-gradient(to top, rgba(10,15,18,0.75) 0%, transparent 55%)",
          }}
          aria-hidden="true"
        />
      </div>

      <div className="relative z-10 flex flex-col justify-center h-full min-h-[80vh] px-8 py-16 max-w-3xl">
        <div className="flex items-center gap-2 mb-4">
          <span className="w-2 h-2 rounded-full bg-primary animate-pulse" aria-hidden="true" />
          <span className="font-mono text-[10px] text-primary uppercase tracking-widest">
            Curvv.ev — EV Flagship
          </span>
        </div>

        <h1
          id="explore-hero-heading"
          className="font-display font-extrabold text-on-surface"
          style={{ fontSize: "clamp(40px, 5.5vw, 72px)", lineHeight: 1.04, letterSpacing: "-0.025em" }}
          data-testid="explore-hero-heading"
        >
          Engineered to evolve.
        </h1>
        <p className="text-body-lg text-on-surface-variant mt-4 max-w-xl leading-relaxed">
          Precision engineering meets intelligent design. Experience the future of
          mobility with our advanced AI-driven vehicle ecosystem.
        </p>

        <div className="flex gap-3 mt-8 flex-wrap">
          <button
            onClick={onCtaClick}
            data-testid="explore-cta-concierge"
            className="flex items-center gap-2 px-6 py-3 rounded-full bg-primary text-on-primary font-body font-semibold text-body-md hover:shadow-glow transition-all duration-200 hover:scale-[1.02]"
          >
            Talk to Concierge
            <span className="material-symbols-outlined text-[16px]" aria-hidden="true">arrow_forward</span>
          </button>
          <button
            onClick={onExploreClick}
            data-testid="explore-cta-lineup"
            className="flex items-center gap-2 px-6 py-3 rounded-full border border-primary text-primary font-body font-semibold text-body-md hover:bg-primary/10 transition-all duration-200"
          >
            Explore Lineup
          </button>
        </div>
      </div>
    </section>
  );
}

// ---------------------------------------------------------------------------
// Pill carousel
// ---------------------------------------------------------------------------

function ModelPillCarousel({
  activeId,
  onSelect,
}: {
  activeId: string | null;
  onSelect: (id: string) => void;
}) {
  const scrollRef = useRef<HTMLDivElement>(null);

  return (
    <div
      className="sticky top-0 z-30 bg-surface/95 backdrop-blur border-b border-outline-variant"
      data-testid="model-pill-carousel"
    >
      <div
        ref={scrollRef}
        className="flex gap-2 overflow-x-auto px-6 py-3 scrollbar-none"
        style={{ scrollbarWidth: "none", WebkitOverflowScrolling: "touch" }}
        role="navigation"
        aria-label="Model lineup navigation"
      >
        {MODELS.map((m) => (
          <button
            key={m.id}
            onClick={() => onSelect(m.id)}
            title={m.tagline}
            aria-label={`${m.label} — ${m.tagline}`}
            aria-pressed={activeId === m.id}
            data-testid={`model-pill-${m.id}`}
            className={`
              flex-shrink-0 px-4 py-1.5 rounded-full border text-[11px] font-mono uppercase tracking-widest whitespace-nowrap transition-all duration-150
              ${activeId === m.id
                ? "bg-primary text-on-primary border-primary shadow-glow"
                : "bg-surface-container text-on-surface-variant border-outline-variant hover:border-primary hover:text-primary"
              }
            `}
          >
            {m.label}
          </button>
        ))}
      </div>
    </div>
  );
}

// ---------------------------------------------------------------------------
// Featured spotlight (3 big cards)
// ---------------------------------------------------------------------------

function FeaturedSpotlight({ onModelClick }: { onModelClick: (id: string) => void }) {
  return (
    <div className="px-6 py-10 max-w-[1400px] mx-auto" data-testid="featured-spotlight">
      <h2 className="font-mono text-label-mono text-on-surface-variant uppercase tracking-widest mb-6">
        Featured
      </h2>
      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        {FEATURED.map((model, idx) => (
          <div
            key={model.id}
            className="relative rounded-2xl overflow-hidden border border-outline-variant bg-surface-container-low group cursor-pointer"
            onClick={() => onModelClick(model.id)}
            data-testid={`featured-card-${model.id}`}
          >
            {/* Uniform subtle radial backdrop so all three cards share the
                same tone regardless of the source image's intrinsic
                background. The gradient is exported from @/lib/model-colors
                so every hero-image surface uses the same tone. */}
            <div
              className="relative h-56 overflow-hidden"
              style={{ background: HERO_BACKDROP_NEUTRAL }}
            >
              <Image
                src={scene7Url(model.heroKey, "$HC-264-129-D$")}
                alt={model.label}
                fill
                unoptimized
                className="object-cover object-center scale-[1.05] group-hover:scale-[1.12] transition-transform duration-500"
                onError={(e) => {
                  (e.currentTarget as HTMLImageElement).style.opacity = "0.3";
                }}
              />
              <div
                className="absolute inset-0 pointer-events-none"
                style={{ background: "linear-gradient(to top, rgba(10,15,18,0.55) 0%, transparent 45%)" }}
              />
              <span className="absolute top-3 left-3 font-mono text-[9px] uppercase tracking-widest text-primary bg-surface/80 px-2 py-0.5 rounded-full">
                {FEATURED_LABELS[idx]}
              </span>
            </div>
            <div className="p-5">
              <div className="flex items-start justify-between gap-2">
                <div>
                  <h3 className="font-display font-bold text-on-surface text-headline-sm">
                    {model.label}
                  </h3>
                  <p className="text-on-surface-variant text-body-sm mt-0.5">
                    {model.tagline}
                  </p>
                </div>
                <span
                  className={`flex-shrink-0 px-2 py-0.5 rounded text-[9px] font-mono uppercase tracking-widest ${
                    model.powertrain === "EV"
                      ? "bg-primary/15 text-primary"
                      : "bg-surface-container-high text-on-surface-variant"
                  }`}
                >
                  {model.powertrain}
                </span>
              </div>
              <p className="font-mono text-on-surface font-bold text-lg mt-3">
                {formatPrice(model.price)}
                <span className="text-on-surface-variant font-normal text-xs ml-1">onwards</span>
              </p>
              <button
                className="mt-4 w-full py-2 rounded-lg border border-primary text-primary font-body text-sm font-medium hover:bg-primary hover:text-on-primary transition-all duration-150"
                data-testid={`featured-explore-${model.id}`}
              >
                EXPLORE
              </button>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}

// ---------------------------------------------------------------------------
// Model card (compact)
// ---------------------------------------------------------------------------

function ModelCard({ model, onClick }: { model: ModelEntry; onClick: () => void }) {
  return (
    <div
      className="bg-surface-container-low border border-outline-variant rounded-xl overflow-hidden cursor-pointer group hover:border-primary transition-colors"
      onClick={onClick}
      data-testid={`model-card-${model.id}`}
    >
      <div
        className="relative h-36 overflow-hidden"
        style={{ background: HERO_BACKDROP_NEUTRAL }}
      >
        <Image
          src={scene7Url(model.heroKey, "$HC-264-129-D$")}
          alt={model.label}
          fill
          unoptimized
          className="object-cover group-hover:scale-105 transition-transform duration-500"
          onError={(e) => {
            (e.currentTarget as HTMLImageElement).style.opacity = "0.2";
          }}
        />
        <span
          className={`absolute top-2 right-2 px-1.5 py-0.5 rounded text-[8px] font-mono uppercase tracking-widest ${
            model.powertrain === "EV"
              ? "bg-primary/90 text-on-primary"
              : "bg-surface/80 text-on-surface-variant"
          }`}
        >
          {model.powertrain}
        </span>
      </div>
      <div className="p-3">
        <p className="font-display font-bold text-on-surface text-sm">{model.label}</p>
        <p className="text-on-surface-variant text-[11px] mt-0.5 truncate">{model.tagline}</p>
        <p className="font-mono text-primary font-semibold text-sm mt-2">
          {formatPrice(model.price)}
        </p>
        <button
          className="mt-2 w-full py-1.5 rounded border border-outline-variant text-on-surface-variant text-[10px] font-mono uppercase tracking-widest hover:border-primary hover:text-primary transition-colors"
          data-testid={`model-card-explore-${model.id}`}
        >
          EXPLORE
        </button>
      </div>
    </div>
  );
}

// ---------------------------------------------------------------------------
// Full model grid
// ---------------------------------------------------------------------------

function ModelGrid({
  onModelClick,
  gridRef,
}: {
  onModelClick: (id: string) => void;
  gridRef: React.RefObject<HTMLDivElement>;
}) {
  return (
    <div className="px-6 py-10 max-w-[1400px] mx-auto" ref={gridRef} data-testid="model-grid">
      <h2 className="font-mono text-label-mono text-on-surface-variant uppercase tracking-widest mb-6">
        Full Lineup — 16 Models
      </h2>
      <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 gap-3">
        {MODELS.map((model) => (
          <ModelCard
            key={model.id}
            model={model}
            onClick={() => onModelClick(model.id)}
          />
        ))}
      </div>
    </div>
  );
}

// ---------------------------------------------------------------------------
// Events data
// ---------------------------------------------------------------------------

const EVENTS = [
  { id: "harrier-launch", icon: "event", title: "New Harrier Launch", date: "Tomorrow, 10:00 AM" },
  { id: "ev-hub", icon: "ev_station", title: "EV Hub Opening", date: "Oct 24, Bangalore" },
  { id: "curvv-drive", icon: "star", title: "Curvv Test Drive", date: "Sat, 11:00 AM" },
];

// ---------------------------------------------------------------------------
// Welcome + Events strip
// ---------------------------------------------------------------------------

function WelcomeStrip() {
  const { customer, isAuthenticated } = useAuth();
  const { tier: plusTier, isPlus } = usePlus();

  let greeting = "Welcome, Commander.";
  if (isAuthenticated && customer?.name) {
    if (isPlus && plusTier) {
      greeting = `Welcome back, Plus ${plusTier.charAt(0).toUpperCase() + plusTier.slice(1)} member.`;
    } else {
      greeting = `Welcome back, ${customer.name}.`;
    }
  }

  return (
    <div className="px-6 py-8 max-w-[1400px] mx-auto grid grid-cols-1 md:grid-cols-2 gap-4" data-testid="welcome-strip">
      <div className="bg-surface-container-low border border-outline-variant rounded-xl p-6 flex flex-col gap-4">
        <div className="flex items-center gap-2">
          <span className="w-2 h-2 rounded-full bg-status-success animate-pulse" aria-hidden="true" />
          <span className="font-mono text-label-mono text-status-success uppercase tracking-widest text-[10px]">
            System Online
          </span>
        </div>
        <h2 className="font-display font-extrabold text-headline-lg text-on-surface" data-testid="welcome-heading">
          {greeting}
        </h2>
        <p className="text-body-md text-on-surface-variant leading-relaxed">
          Your digital concierge is ready. Whether you are exploring our latest EV
          fleet or managing your existing maintenance schedule, I am here to
          streamline your journey.
        </p>
        <div className="flex gap-2 flex-wrap">
          <a
            href="/my-vehicle"
            className="px-4 py-2 border border-outline-variant rounded text-body-sm text-on-surface hover:border-primary hover:text-primary transition-colors"
            data-testid="welcome-fleet-link"
          >
            View Fleet
          </a>
          <a
            href="/service"
            className="px-4 py-2 border border-outline-variant rounded text-body-sm text-on-surface hover:border-primary hover:text-primary transition-colors"
            data-testid="welcome-support-link"
          >
            Support
          </a>
        </div>
      </div>

      <div className="bg-surface-container-low border border-outline-variant rounded-xl p-6 flex flex-col gap-4">
        <h2 className="font-mono text-label-mono text-on-surface-variant uppercase tracking-widest text-[10px]">
          Upcoming Events
        </h2>
        <div className="flex flex-col gap-3">
          {EVENTS.map((ev) => (
            <div key={ev.id} className="flex items-center gap-3">
              <div className="w-9 h-9 rounded-lg bg-surface-container-high flex items-center justify-center flex-shrink-0">
                <span className="material-symbols-outlined text-[18px] text-primary" aria-hidden="true">
                  {ev.icon}
                </span>
              </div>
              <div>
                <p className="text-body-sm text-on-surface font-medium">{ev.title}</p>
                <p className="font-mono text-[10px] text-on-surface-variant">{ev.date}</p>
              </div>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}

// ---------------------------------------------------------------------------
// Footer
// ---------------------------------------------------------------------------

const FOOTER_LINKS = [
  { label: "Tata Capital", href: "https://www.tatacapital.com" },
  { label: "Tata AIG", href: "https://www.tataaig.com" },
  { label: "Tata Power EZ", href: "https://www.tatapower-ez.com" },
  { label: "Tata Neu", href: "https://www.tataneu.com" },
];

function ExploreFooter() {
  return (
    <footer className="border-t border-outline-variant px-6 py-6 max-w-[1400px] mx-auto" data-testid="explore-footer">
      <div className="flex flex-col sm:flex-row gap-4 items-start sm:items-center justify-between">
        <div>
          <p className="font-mono text-[10px] text-on-surface-variant uppercase tracking-widest">
            Tata Motors Helpline
          </p>
          <a
            href="tel:18002098282"
            className="font-mono text-on-surface font-semibold hover:text-primary transition-colors"
            data-testid="footer-helpline"
          >
            1800 209 8282
          </a>
        </div>
        <div className="flex gap-4 flex-wrap">
          {FOOTER_LINKS.map((link) => (
            <a
              key={link.label}
              href={link.href}
              target="_blank"
              rel="noopener noreferrer"
              className="font-mono text-[10px] text-on-surface-variant uppercase tracking-widest hover:text-primary transition-colors"
              data-testid={`footer-link-${link.label.toLowerCase().replace(/\s/g, "-")}`}
            >
              {link.label}
            </a>
          ))}
        </div>
      </div>
    </footer>
  );
}

// ---------------------------------------------------------------------------
// Visual payload area
// ---------------------------------------------------------------------------

function VisualArea() {
  const { visualPayload } = useConversationStore();
  if (!visualPayload) return null;
  return (
    <div className="px-6 pb-8 max-w-[1400px] mx-auto" data-testid="explore-visual-area">
      <VisualPayloadRenderer payload={visualPayload} onSendTurn={() => {}} />
    </div>
  );
}

// ---------------------------------------------------------------------------
// Page
// ---------------------------------------------------------------------------

export default function ExplorePage() {
  const router = useRouter();
  const { setVisualPayload } = useConversationStore();
  const [activeModelId, setActiveModelId] = useState<string | null>(null);
  const gridRef = useRef<HTMLDivElement>(null!);

  function handleCta() {
    window.dispatchEvent(new CustomEvent("tata:open-concierge"));
  }

  function handleExploreClick() {
    gridRef.current?.scrollIntoView({ behavior: "smooth" });
  }

  const handleModelClick = useCallback(
    async (modelId: string) => {
      setActiveModelId(modelId);
      try {
        const res = await fetch(
          `${process.env.NEXT_PUBLIC_BACKEND_URL ?? "http://localhost:8000"}/api/catalog/models/${modelId}`
        );
        if (res.ok) {
          const data = await res.json();
          setVisualPayload({ type: "model_card", data, layout_hint: "right_panel" });
        }
      } catch {
        // ignore network errors — user still navigates
      }
      router.push(`/concierge?model=${modelId}`);
    },
    [router, setVisualPayload]
  );

  return (
    <ConciergeLayout currentTab="explore" currentStage="prospect">
      <ExploreHero onCtaClick={handleCta} onExploreClick={handleExploreClick} />
      <ModelPillCarousel activeId={activeModelId} onSelect={handleModelClick} />
      <FeaturedSpotlight onModelClick={handleModelClick} />
      <ModelGrid onModelClick={handleModelClick} gridRef={gridRef} />
      <VisualArea />
      <WelcomeStrip />
      <ExploreFooter />
    </ConciergeLayout>
  );
}
