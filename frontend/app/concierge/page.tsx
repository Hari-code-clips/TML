"use client";

/**
 * /concierge — Model-detail surface with auto-open drawer.
 * Two-column: left 60% vehicle 360° view + color palette, right 40% open drawer.
 * Matches screenshot 11.19.59.
 */

import { useState, useRef, useEffect } from "react";
import Image from "next/image";
import { useSearchParams } from "next/navigation";
import TopBar from "@/components/design-system/TopBar";
import ConciergeDrawer from "@/components/concierge/ConciergeDrawer";
import BottomUtilityBar from "@/components/design-system/BottomUtilityBar";
import { useConversationStore } from "@/lib/store";
import { cn } from "@/lib/cn";
import { scene7Url } from "@/lib/scene7";

/**
 * Verified Scene7 hero keys from data/catalog_scraped.json — these all
 * return HTTP 200. The page accepts ?model=<id> to swap the hero.
 */
const MODEL_HERO_KEYS: Record<string, { key: string; displayName: string; tagline: string }> = {
  curvv_ev:   { key: "curvv-ev",        displayName: "Tata Curvv EV",   tagline: "Drive the Curvv" },
  nexon_ev:   { key: "oxide",           displayName: "Tata Nexon.ev",   tagline: "Drive Better Tomorrow" },
  harrier_ev: { key: "harrier-ev-nav",  displayName: "Tata Harrier.ev", tagline: "Power. Reimagined." },
  punch_ev:   { key: "punch-ev-fearlessyellow-new", displayName: "Tata Punch.ev",   tagline: "Empowered Mobility" },
  curvv_ice:  { key: "navigation-5",    displayName: "Tata Curvv",      tagline: "Where SUV muscle meets coupé finesse" },
  nexon_ice:  { key: "navigation-2",    displayName: "Tata Nexon",      tagline: "It's #WayAhead" },
  harrier_ice:{ key: "1920x925-h-s",    displayName: "Tata Harrier",    tagline: "We are Warriors, We are Harriers" },
  safari:     { key: "safari-red-dark-navigation", displayName: "Tata Safari", tagline: "Reclaim Your Life" },
};

const COLOR_PALETTE = [
  { key: "cyan",  hex: "#67E8F9", label: "Cosmic Cyan" },
  { key: "white", hex: "#F4F4F0", label: "Pristine White" },
  { key: "grey",  hex: "#9BB3BF", label: "Magnetic Grey" },
  { key: "red",   hex: "#EF4444", label: "Flame Red" },
];

const VARIANTS = [
  { key: "creative-45", label: "Creative 45" },
  { key: "empowered",   label: "Empowered+" },
  { key: "excellence",  label: "Excellence" },
];

// Default quick chips for model_card surface
const DEFAULT_CHIPS = [
  { label: "Range & Charging", hint_text: "Tell me about the range and charging options", target_intent: "ev_advisor" },
  { label: "Safety Features",  hint_text: "What are the key safety features?",             target_intent: "sales" },
  { label: "Test Drive",        hint_text: "I want to book a test drive",                   target_intent: "test_drive" },
];

export default function ConciergePage() {
  const [activeColor, setActiveColor] = useState("cyan");
  const [activeVariant, setActiveVariant] = useState("creative-45");
  const [imageFailed, setImageFailed] = useState(false);
  const drawerApiRef = useRef<{ open: () => void; triggerVoice: () => void } | null>(null);

  const { setSuggestedNextActions, suggestedNextActions } = useConversationStore();
  const searchParams = useSearchParams();
  const modelId = searchParams.get("model") ?? "curvv_ev";
  const heroModel = MODEL_HERO_KEYS[modelId] ?? MODEL_HERO_KEYS.curvv_ev;
  const heroImage = scene7Url(heroModel.key, "$BA-1920-925-D$");

  // Seed chips + force-open the drawer (defensive against hydration races)
  useEffect(() => {
    if (suggestedNextActions.length === 0) {
      setSuggestedNextActions(DEFAULT_CHIPS);
    }
    // Defensive: ensure the drawer is open on this surface even if the
    // initial defaultOpen prop was lost during hydration.
    const t = setTimeout(() => drawerApiRef.current?.open(), 50);
    return () => clearTimeout(t);
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  const currentColor = COLOR_PALETTE.find((c) => c.key === activeColor);
  const currentVariant = VARIANTS.find((v) => v.key === activeVariant);

  return (
    <div className="min-h-screen bg-background flex flex-col" style={{ paddingBottom: "56px" }}>
      <TopBar />

      <div className="flex-1 flex flex-col lg:flex-row overflow-hidden">
        {/* Left column — 60% vehicle view */}
        <div className="flex-1 flex flex-col lg:border-r border-outline-variant overflow-y-auto">
          {/* Hero image */}
          <div
            className="relative flex-1"
            style={{ minHeight: "420px", background: "linear-gradient(135deg, #0E1419 0%, #151D22 100%)" }}
            aria-label="360 degree vehicle view"
          >
            {!imageFailed ? (
              <Image
                src={heroImage}
                alt={heroModel.displayName}
                fill
                unoptimized
                priority
                className="object-contain object-center"
                onError={() => setImageFailed(true)}
              />
            ) : (
              <div className="absolute inset-0 flex items-center justify-center">
                <div className="text-center">
                  <p className="font-display font-extrabold text-display-lg text-on-surface">
                    {heroModel.displayName}
                  </p>
                  <p className="font-body text-body-lg text-on-surface-variant mt-unit-sm">
                    {heroModel.tagline}
                  </p>
                </div>
              </div>
            )}

            {/* Title overlay — always visible */}
            <div className="absolute top-unit-lg left-unit-lg right-unit-lg pointer-events-none">
              <p className="font-display font-extrabold text-headline-lg text-on-surface drop-shadow-lg">
                {heroModel.displayName}
              </p>
              <p className="font-mono text-label-mono text-primary uppercase tracking-widest mt-1">
                {heroModel.tagline}
              </p>
            </div>

            {/* 360 VIEW badge */}
            <div className="absolute bottom-unit-md left-1/2 -translate-x-1/2 flex items-center gap-unit-sm bg-surface-container/90 border border-outline-variant rounded-full px-unit-md py-unit-sm backdrop-blur-sm">
              <button aria-label="Rotate left" className="text-on-surface-variant hover:text-primary transition-colors">
                <span className="material-symbols-outlined text-[18px]" aria-hidden="true">rotate_left</span>
              </button>
              <span className="font-mono text-label-mono text-on-surface tracking-widest">360 VIEW</span>
              <button aria-label="Rotate right" className="text-on-surface-variant hover:text-primary transition-colors">
                <span className="material-symbols-outlined text-[18px]" aria-hidden="true">rotate_right</span>
              </button>
            </div>
          </div>

          {/* Color palette + selected variant row */}
          <div className="flex flex-col sm:flex-row gap-unit-md px-unit-lg py-unit-md border-t border-outline-variant bg-surface-container-lowest">
            {/* Color palette */}
            <div className="flex-1">
              <p className="font-mono text-label-mono text-on-surface-variant uppercase tracking-widest mb-unit-sm">COLOR PALETTE</p>
              <div className="flex items-center gap-unit-sm">
                {COLOR_PALETTE.map((color) => (
                  <button
                    key={color.key}
                    onClick={() => setActiveColor(color.key)}
                    aria-label={color.label}
                    className={cn(
                      "w-7 h-7 rounded-full border-2 transition-all",
                      activeColor === color.key
                        ? "border-primary scale-110"
                        : "border-transparent hover:border-outline",
                    )}
                    style={{ backgroundColor: color.hex }}
                  />
                ))}
                {currentColor && (
                  <span className="font-mono text-[11px] text-primary ml-unit-sm">
                    {currentColor.label}
                  </span>
                )}
              </div>
            </div>

            {/* Selected variant */}
            <div className="flex-shrink-0 bg-surface-container border border-outline-variant rounded-lg px-unit-md py-unit-sm">
              <p className="font-mono text-label-mono text-on-surface-variant uppercase tracking-widest">SELECTED VARIANT</p>
              <div className="flex items-center justify-between gap-unit-md mt-[4px]">
                <span className="font-display font-bold text-body-lg text-on-surface">
                  {currentVariant?.label}
                </span>
                <button className="font-mono text-label-mono text-primary flex items-center gap-1 hover:text-primary/80 transition-colors">
                  CHANGE
                  <span className="material-symbols-outlined text-[14px]" aria-hidden="true">edit</span>
                </button>
              </div>
            </div>
          </div>

          {/* VIN */}
          <div className="px-unit-lg py-unit-sm bg-surface-container-lowest border-t border-outline-variant">
            <span className="font-mono text-[11px] text-on-surface-variant">
              VIN: 2024-TATA-CURVV-EV-001
            </span>
          </div>
        </div>

        {/* Right column — always-open drawer rendered inline */}
        <div className="w-full lg:w-[420px] flex-shrink-0 border-l border-outline-variant">
          <ConciergeDrawer
            currentTab="explore"
            defaultOpen
            onRef={(api) => { drawerApiRef.current = api; }}
          />
        </div>
      </div>

      <BottomUtilityBar
        onMicPress={() => drawerApiRef.current?.triggerVoice()}
        onChatPress={() => drawerApiRef.current?.open()}
      />
    </div>
  );
}
