"use client";

/**
 * /explore — Command-center hero landing page.
 * Matches screenshot 11.19.52: full-bleed hero, "Engineered to evolve.",
 * pill CTA, right-floating icon column, Welcome back card, Upcoming Events.
 */

import Image from "next/image";
import ConciergeLayout from "@/components/concierge/ConciergeLayout";
import VisualPayloadRenderer from "@/components/visual/VisualPayloadRenderer";
import { useConversationStore } from "@/lib/store";
import { useRef } from "react";

// Scene7 hero — Curvv EV featured shot
const HERO_SRC =
  "https://s7ap1.scene7.com/is/image/tatamotors/curvv-ev-01?$T1x1-L$&fmt=webp";

// ---------------------------------------------------------------------------
// Upcoming events data
// ---------------------------------------------------------------------------

const EVENTS = [
  {
    id: "harrier",
    icon: "event",
    title: "New Harrier Launch",
    date: "Tomorrow, 10:00 AM",
  },
  {
    id: "ev-hub",
    icon: "ev_station",
    title: "EV Hub Opening",
    date: "Oct 24, Bangalore",
  },
  {
    id: "curvv",
    icon: "star",
    title: "Curvv EV Showcase",
    date: "Nov 01, Mumbai",
  },
];

// ---------------------------------------------------------------------------
// Hero section
// ---------------------------------------------------------------------------

function ExploreHero({ onCtaClick }: { onCtaClick: () => void }) {
  return (
    <section
      className="relative w-full overflow-hidden"
      style={{ minHeight: "75vh" }}
      aria-labelledby="explore-hero-heading"
    >
      {/* Background image */}
      <div className="absolute inset-0">
        <Image
          src={HERO_SRC}
          alt="Tata Motors vehicle"
          fill
          unoptimized
          priority
          className="object-cover object-center"
          onError={(e) => {
            // Fallback gradient if Scene7 is unavailable
            (e.currentTarget as HTMLImageElement).style.display = "none";
          }}
        />
        {/* Dark gradient overlay */}
        <div
          className="absolute inset-0"
          style={{
            background:
              "linear-gradient(to right, rgba(10,15,18,0.85) 40%, rgba(10,15,18,0.3) 100%), linear-gradient(to top, rgba(10,15,18,0.7) 0%, transparent 60%)",
          }}
          aria-hidden="true"
        />
      </div>

      {/* Content overlay */}
      <div className="relative z-10 flex flex-col justify-center h-full min-h-[75vh] px-unit-lg py-unit-xl max-w-2xl">
        <h1
          id="explore-hero-heading"
          className="font-display font-extrabold text-on-surface"
          style={{ fontSize: "clamp(36px, 5vw, 64px)", lineHeight: 1.05, letterSpacing: "-0.02em" }}
          data-testid="explore-hero-heading"
        >
          Engineered to evolve.
        </h1>
        <p className="text-body-lg text-on-surface-variant mt-unit-md max-w-xl">
          Precision engineering meets intelligent design. Experience the future of
          mobility with our advanced AI-driven vehicle ecosystem.
        </p>

        {/* CTA pill */}
        <button
          onClick={onCtaClick}
          data-testid="explore-cta-pill"
          className="mt-unit-lg self-start flex items-center gap-unit-sm px-unit-lg py-unit-md rounded-full bg-primary text-on-primary font-body font-medium text-body-md hover:shadow-glow transition-all duration-200 hover:scale-[1.02]"
        >
          How can we help you find your Tata today?
          <span className="material-symbols-outlined text-[18px]" aria-hidden="true">arrow_forward</span>
        </button>
      </div>

      {/* Right floating icon column */}
      <div className="absolute top-1/2 right-4 -translate-y-1/2 z-10 flex flex-col gap-unit-sm" aria-hidden="true">
        {[
          { icon: "settings", label: "Settings" },
          { icon: "help",     label: "Help" },
          { icon: "notifications", label: "Notifications" },
        ].map((item) => (
          <button
            key={item.icon}
            aria-label={item.label}
            className="w-10 h-10 rounded-full bg-surface-container/80 border border-outline-variant text-on-surface-variant hover:text-primary hover:border-primary transition-colors flex items-center justify-center"
          >
            <span className="material-symbols-outlined text-[18px]">{item.icon}</span>
          </button>
        ))}
      </div>
    </section>
  );
}

// ---------------------------------------------------------------------------
// Below-the-fold content
// ---------------------------------------------------------------------------

function BelowFoldCards({ onCtaClick }: { onCtaClick: () => void }) {
  return (
    <div className="px-unit-lg py-unit-lg grid grid-cols-1 md:grid-cols-2 gap-unit-md max-w-container mx-auto">
      {/* Welcome back card */}
      <div className="bg-surface-container-low border border-outline-variant rounded-xl p-unit-lg flex flex-col gap-unit-md">
        {/* SYSTEM ONLINE indicator */}
        <div className="flex items-center gap-unit-sm">
          <span className="w-2 h-2 rounded-full bg-status-success inline-block animate-pulse" aria-hidden="true" />
          <span className="font-mono text-label-mono text-status-success uppercase tracking-widest">
            SYSTEM ONLINE
          </span>
        </div>
        <h2 className="font-display font-extrabold text-headline-lg text-on-surface">
          Welcome back, Commander.
        </h2>
        <p className="text-body-md text-on-surface-variant leading-relaxed">
          Your digital concierge is ready. Whether you are exploring our latest EV
          fleet or managing your existing maintenance schedule, I am here to
          streamline your journey.
        </p>
        <div className="flex gap-unit-sm flex-wrap mt-unit-sm">
          <a
            href="/my-vehicle"
            className="px-unit-md py-unit-sm border border-outline-variant rounded text-body-sm text-on-surface hover:border-primary hover:text-primary transition-colors"
          >
            View Fleet
          </a>
          <a
            href="/service"
            className="px-unit-md py-unit-sm border border-outline-variant rounded text-body-sm text-on-surface hover:border-primary hover:text-primary transition-colors"
          >
            Support
          </a>
        </div>
      </div>

      {/* Upcoming Events card */}
      <div className="bg-surface-container-low border border-outline-variant rounded-xl p-unit-lg flex flex-col gap-unit-md">
        <h2 className="font-mono text-label-mono text-on-surface-variant uppercase tracking-widest">
          UPCOMING EVENTS
        </h2>
        <div className="flex flex-col gap-unit-sm">
          {EVENTS.map((ev) => (
            <div key={ev.id} className="flex items-center gap-unit-md">
              <div className="w-9 h-9 rounded-lg bg-surface-container-high flex items-center justify-center flex-shrink-0">
                <span className="material-symbols-outlined text-[18px] text-primary" aria-hidden="true">
                  {ev.icon}
                </span>
              </div>
              <div>
                <p className="text-body-sm text-on-surface font-medium">{ev.title}</p>
                <p className="font-mono text-[11px] text-on-surface-variant">{ev.date}</p>
              </div>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}

// ---------------------------------------------------------------------------
// Visual payload area (model cards etc from concierge)
// ---------------------------------------------------------------------------

function VisualArea() {
  const { visualPayload } = useConversationStore();
  if (!visualPayload) return null;
  return (
    <div className="px-unit-lg pb-unit-lg max-w-container mx-auto" data-testid="explore-visual-area">
      <VisualPayloadRenderer payload={visualPayload} onSendTurn={() => {}} />
    </div>
  );
}

// ---------------------------------------------------------------------------
// Page
// ---------------------------------------------------------------------------

export default function ExplorePage() {
  // We need to open the drawer when the CTA is clicked.
  // ConciergeLayout exposes an imperative API via BottomUtilityBar.
  // We use a simple ref trick: the CTA pill click triggers the same
  // mechanism as pressing the floating chat button.
  const openDrawerRef = useRef<(() => void) | null>(null);

  // Because ConciergeLayout controls the drawer, we pass a callback
  // that triggers via the bottom bar's onChatPress pathway.
  // The cleanest approach: use a global event.
  function handleCta() {
    // Dispatch a custom event that ConciergeLayout listens to
    window.dispatchEvent(new CustomEvent("tata:open-concierge"));
  }

  return (
    <ExplorePageInner />
  );
}

function ExplorePageInner() {
  function handleCta() {
    window.dispatchEvent(new CustomEvent("tata:open-concierge"));
  }

  return (
    <ConciergeLayout currentTab="explore" currentStage="prospect">
      <ExploreHero onCtaClick={handleCta} />
      <BelowFoldCards onCtaClick={handleCta} />
      <VisualArea />
    </ConciergeLayout>
  );
}
