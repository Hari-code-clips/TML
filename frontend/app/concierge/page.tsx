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
 * Verified Scene7 hero keys from data/catalog_scraped.json — every key
 * here was curl'd to HTTP 200. Each model has 2-4 angle keys so the
 * Rotate L/R buttons cycle through different vehicle angles ("360 view"
 * — a pragmatic substitute for true 360° spin which would require 36+
 * frames Tata's CDN doesn't expose).
 *
 * `ns` is the Scene7 namespace: "tatamotors" or "tatapassenger".
 */
interface AngleKey { key: string; ns: "tatamotors" | "tatapassenger" }
interface HeroModel { angles: AngleKey[]; displayName: string; tagline: string }

const MODEL_HERO_KEYS: Record<string, HeroModel> = {
  curvv_ev: {
    angles: [
      { key: "curvv-ev",         ns: "tatamotors"     },
      { key: "curv-ev-emp-vs",   ns: "tatapassenger"  },
    ],
    displayName: "Tata Curvv EV",
    tagline: "Drive the Curvv",
  },
  nexon_ev: {
    angles: [
      { key: "oxide",                       ns: "tatamotors"    },
      { key: "nexon-ev-empowered-oxide",    ns: "tatapassenger" },
    ],
    displayName: "Tata Nexon.ev",
    tagline: "Drive Better Tomorrow",
  },
  harrier_ev: {
    angles: [
      { key: "harrier-ev-nav", ns: "tatamotors" },
    ],
    displayName: "Tata Harrier.ev",
    tagline: "Power. Reimagined.",
  },
  punch_ev: {
    angles: [
      { key: "punch-ev-fearlessyellow-new", ns: "tatamotors"    },
      { key: "punch-ev-fearlessyellow",     ns: "tatapassenger" },
    ],
    displayName: "Tata Punch.ev",
    tagline: "Empowered Mobility",
  },
  curvv_ice: {
    angles: [{ key: "home-banner-without-price", ns: "tatamotors" }],
    displayName: "Tata Curvv",
    tagline: "Where SUV muscle meets coupé finesse",
  },
  nexon_ice: {
    angles: [{ key: "navigation-2", ns: "tatamotors" }],
    displayName: "Tata Nexon",
    tagline: "It's #WayAhead",
  },
  harrier_ice: {
    angles: [{ key: "1920x925-h-s", ns: "tatamotors" }],
    displayName: "Tata Harrier",
    tagline: "We are Warriors, We are Harriers",
  },
  safari: {
    angles: [{ key: "safari-red-dark-navigation", ns: "tatamotors" }],
    displayName: "Tata Safari",
    tagline: "Reclaim Your Life",
  },
};

function angleUrl(angle: AngleKey): string {
  // fit=crop is omitted — it returns 403 against several Tata Scene7 presets.
  return `https://s7ap1.scene7.com/is/image/${angle.ns}/${angle.key}?$BA-1920-925-D$&fmt=avif-alpha`;
}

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
  const [angleIndex, setAngleIndex] = useState(0);
  const [isRotating, setIsRotating] = useState(false);
  const drawerApiRef = useRef<{ open: () => void; triggerVoice: () => void } | null>(null);

  const { setSuggestedNextActions, suggestedNextActions } = useConversationStore();
  const searchParams = useSearchParams();
  const modelId = searchParams.get("model") ?? "curvv_ev";
  const heroModel = MODEL_HERO_KEYS[modelId] ?? MODEL_HERO_KEYS.curvv_ev;
  const currentAngle = heroModel.angles[angleIndex % heroModel.angles.length];
  const heroImage = angleUrl(currentAngle);

  function rotateLeft() {
    setIsRotating(true);
    setAngleIndex((i) => (i - 1 + heroModel.angles.length) % heroModel.angles.length);
    setTimeout(() => setIsRotating(false), 250);
    setImageFailed(false);
  }
  function rotateRight() {
    setIsRotating(true);
    setAngleIndex((i) => (i + 1) % heroModel.angles.length);
    setTimeout(() => setIsRotating(false), 250);
    setImageFailed(false);
  }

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
                key={`${modelId}-${angleIndex}`}
                src={heroImage}
                alt={`${heroModel.displayName} — angle ${angleIndex + 1} of ${heroModel.angles.length}`}
                fill
                unoptimized
                priority
                className={cn(
                  "object-contain object-center transition-all duration-300",
                  isRotating ? "opacity-50 scale-95" : "opacity-100 scale-100",
                )}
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

            {/* 360 VIEW badge — rotate L/R cycles through angle keys */}
            <div className="absolute bottom-unit-md left-1/2 -translate-x-1/2 flex items-center gap-unit-sm bg-surface-container/90 border border-outline-variant rounded-full px-unit-md py-unit-sm backdrop-blur-sm">
              <button
                onClick={rotateLeft}
                aria-label="Previous angle"
                disabled={heroModel.angles.length < 2}
                className="text-on-surface-variant hover:text-primary transition-colors disabled:opacity-30 disabled:cursor-not-allowed"
                data-testid="concierge-rotate-left"
              >
                <span className="material-symbols-outlined text-[18px]" aria-hidden="true">rotate_left</span>
              </button>
              <span className="font-mono text-label-mono text-on-surface tracking-widest">
                360 VIEW · {angleIndex + 1}/{heroModel.angles.length}
              </span>
              <button
                onClick={rotateRight}
                aria-label="Next angle"
                disabled={heroModel.angles.length < 2}
                className="text-on-surface-variant hover:text-primary transition-colors disabled:opacity-30 disabled:cursor-not-allowed"
                data-testid="concierge-rotate-right"
              >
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
