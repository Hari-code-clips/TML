"use client";

/**
 * /concierge — Model-detail surface with auto-open drawer.
 * Two-column: left 60% vehicle 360° view + color palette, right 40% open drawer.
 * Matches screenshot 11.19.59.
 */

import { useState, useRef, useEffect, useMemo } from "react";
import Image from "next/image";
import { useSearchParams } from "next/navigation";
import TopBar from "@/components/design-system/TopBar";
import ConciergeDrawer from "@/components/concierge/ConciergeDrawer";
import BottomUtilityBar from "@/components/design-system/BottomUtilityBar";
import { useConversationStore } from "@/lib/store";
import { cn } from "@/lib/cn";
import { scene7Url } from "@/lib/scene7";
import {
  MODEL_COLOR_PALETTES,
  paletteHeroUrl,
  paletteBackdrop,
  type ModelPalette,
} from "@/lib/model-colors";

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

// All 16 models. Each `angles[]` lists exterior view keys verified in
// data/catalog_scraped.json (HTTP 200 on 2026-05-28). The Rotate L/R
// buttons cycle through these — at least 2 angles per model wherever the
// CDN exposes them. The Harrier ICE entry intentionally avoids
// `1920x925-h-s` (the Hyperion marketing poster) so the framing stays
// consistent with the side-profile shots elsewhere in the app.
const MODEL_HERO_KEYS: Record<string, HeroModel> = {
  curvv_ev: {
    angles: [
      { key: "curvv-ev",       ns: "tatamotors"    },
      { key: "curv-ev-emp-vs", ns: "tatapassenger" },
    ],
    displayName: "Tata Curvv.ev",
    tagline: "Drive the Curvv",
  },
  curvv_ice: {
    angles: [
      { key: "home-banner-without-price", ns: "tatamotors" },
      { key: "d-overview-banner",         ns: "tatamotors" },
    ],
    displayName: "Tata Curvv",
    tagline: "Where SUV muscle meets coupé finesse",
  },
  nexon_ev: {
    angles: [
      { key: "oxide",                    ns: "tatamotors"    },
      { key: "nexon-ev-empowered-oxide", ns: "tatapassenger" },
    ],
    displayName: "Tata Nexon.ev",
    tagline: "Drive Better Tomorrow",
  },
  nexon_ice: {
    angles: [
      { key: "navigation-2", ns: "tatamotors" },
    ],
    displayName: "Tata Nexon",
    tagline: "It's #WayAhead",
  },
  harrier_ev: {
    angles: [
      { key: "harrier-ev-nav",                          ns: "tatamotors"    },
      { key: "ar-sn-tata-harrier-eturna-ev-sideshot-v2-1", ns: "tatapassenger" },
      { key: "harrier-ev-empowered-awd-nainitalnocturne",  ns: "tatapassenger" },
    ],
    displayName: "Tata Harrier.ev",
    tagline: "Power. Reimagined.",
  },
  harrier_ice: {
    // Tata server-side swapped `1920x925-harrier-nitro-crimson` to the
    // Hyperion marketing poster. `nitro-crimson-navigation` still serves
    // a clean side-profile on white. We only have one real Harrier ICE
    // exterior view — the colour palette below provides the second axis
    // of variation.
    angles: [
      { key: "nitro-crimson-navigation", ns: "tatamotors" },
    ],
    displayName: "Tata Harrier",
    tagline: "We are Warriors, We are Harriers",
  },
  safari: {
    angles: [
      { key: "d-safari-red-dark-overview",   ns: "tatamotors" },
      { key: "safari-red-dark-navigation",   ns: "tatamotors" },
    ],
    displayName: "Tata Safari",
    tagline: "Reclaim Your Life",
  },
  punch_ev: {
    angles: [
      { key: "punch-ev-fearlessyellow-new", ns: "tatamotors"    },
      { key: "punch-ev-fearlessyellow",     ns: "tatapassenger" },
      { key: "d-final-punch-banner",        ns: "tatapassenger" },
    ],
    displayName: "Tata Punch.ev",
    tagline: "Empowered Mobility",
  },
  punch_ice: {
    angles: [
      { key: "punch-mce-navigation",          ns: "tatamotors" },
      { key: "d-home-new-punch-banner-new",   ns: "tatamotors" },
    ],
    displayName: "Tata Punch",
    tagline: "The no-compromise SUV",
  },
  altroz: {
    angles: [
      { key: "altroz-homepage-banner-desktop", ns: "tatamotors" },
      { key: "all-new-altroz-navigation",      ns: "tatamotors" },
    ],
    displayName: "Tata Altroz",
    tagline: "Feel Special",
  },
  tiago_ev: {
    angles: [
      { key: "tiago-ev-jogger-banner-d",     ns: "tatapassenger" },
      { key: "creative-plus-24-dehradun-dew", ns: "tatapassenger" },
    ],
    displayName: "Tata Tiago.ev",
    tagline: "It's Effortless",
  },
  tiago_ice: {
    angles: [
      { key: "overview-tiago-web",            ns: "tatamotors" },
      { key: "vibrance-varanasi-side-6",      ns: "tatamotors" },
      { key: "the-next-gen-tiago-navigation", ns: "tatamotors" },
    ],
    displayName: "Tata Tiago",
    tagline: "It's Seriously fun",
  },
  tigor_ev: {
    angles: [
      { key: "tigor-ev-xz-magnetic-red", ns: "tatapassenger" },
    ],
    displayName: "Tata Tigor.ev",
    tagline: "Drive Effortless",
  },
  tigor_ice: {
    angles: [
      { key: "homepage-1",   ns: "tatamotors" },
      { key: "navigation-4", ns: "tatamotors" },
    ],
    displayName: "Tata Tigor",
    tagline: "Sedan for the Stars",
  },
  sierra: {
    angles: [
      { key: "exterior-design-1920x925", ns: "tatamotors" },
      { key: "sierra-new-web",           ns: "tatamotors" },
    ],
    displayName: "Tata Sierra",
    tagline: "The legend returns",
  },
  xpres: {
    angles: [
      { key: "new-xpres-banner-desktop", ns: "tatamotors" },
      { key: "xpres-navigation-new",     ns: "tatamotors" },
    ],
    displayName: "Tata XPRES",
    tagline: "Built for Fleet",
  },
};

function angleUrl(angle: AngleKey): string {
  // fit=crop is omitted — it returns 403 against several Tata Scene7 presets.
  return `https://s7ap1.scene7.com/is/image/${angle.ns}/${angle.key}?$BA-1920-925-D$&fmt=avif-alpha`;
}

// COLOR_PALETTE is now per-model — driven by MODEL_COLOR_PALETTES in
// @/lib/model-colors. Each swatch carries the swatch hex (for backdrop
// tint) and, where the CDN exposes a colour-specific banner, a Scene7
// image key that swaps the hero on click.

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
  const [activeVariant, setActiveVariant] = useState("creative-45");
  const [imageFailed, setImageFailed] = useState(false);
  const [angleIndex, setAngleIndex] = useState(0);
  const [isRotating, setIsRotating] = useState(false);
  const [autoRotate, setAutoRotate] = useState(true);
  const drawerApiRef = useRef<{ open: () => void; triggerVoice: () => void } | null>(null);

  const { setSuggestedNextActions, suggestedNextActions } = useConversationStore();
  const searchParams = useSearchParams();
  const modelId = searchParams.get("model") ?? "curvv_ev";
  const heroModel = MODEL_HERO_KEYS[modelId] ?? MODEL_HERO_KEYS.curvv_ev;

  // Per-model color palette. Falls back to a neutral one if the model
  // isn't mapped (shouldn't happen — every modelId has an entry).
  const palette: ModelPalette = useMemo(
    () => MODEL_COLOR_PALETTES[modelId] ?? MODEL_COLOR_PALETTES.curvv_ev,
    [modelId],
  );

  // Active colour state — seeded with the model's first (canonical) colour
  // whenever the modelId changes.
  const [activeColor, setActiveColor] = useState(() => palette.colors[0]?.key ?? "");
  useEffect(() => {
    setActiveColor(palette.colors[0]?.key ?? "");
    setAngleIndex(0);
    setImageFailed(false);
  }, [palette]);

  const currentColor = palette.colors.find((c) => c.key === activeColor) ?? palette.colors[0];

  // Hero image source. If the active colour has a CDN-verified banner,
  // use that. Otherwise fall through to the angle map so genuine multi-
  // angle models (curvv_ev, harrier_ev) still rotate.
  const heroImage = useMemo(() => {
    if (currentColor?.imageKey) {
      return paletteHeroUrl(modelId, currentColor.key);
    }
    const angle = heroModel.angles[angleIndex % heroModel.angles.length];
    return angleUrl(angle);
  }, [modelId, currentColor, angleIndex, heroModel]);

  const backdrop = useMemo(
    () => paletteBackdrop(currentColor?.hex ?? "#67E8F9"),
    [currentColor],
  );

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

  // Auto-cycle the palette every 2.4s while autoRotate is on. We cycle
  // only colours that have a real CDN banner — cycling through tint-only
  // colours would leave the car visibly the wrong colour, which reads as
  // broken. The backdrop hex still updates correctly on manual taps.
  useEffect(() => {
    if (!autoRotate) return;
    const cyclable = palette.colors.filter((c) => c.imageKey);
    if (cyclable.length < 2) {
      // Only one (or zero) image-bearing colours — also cycle multi-angle
      // banners in the angle map if we have them, so the surface still has
      // life. Fall through to angle rotation.
      if (heroModel.angles.length < 2) return;
      const id = setInterval(() => {
        setIsRotating(true);
        setAngleIndex((i) => (i + 1) % heroModel.angles.length);
        setTimeout(() => setIsRotating(false), 280);
      }, 2400);
      return () => clearInterval(id);
    }
    const id = setInterval(() => {
      setActiveColor((cur) => {
        const idx = cyclable.findIndex((c) => c.key === cur);
        const next = cyclable[(idx + 1) % cyclable.length].key;
        return next;
      });
      setIsRotating(true);
      setTimeout(() => setIsRotating(false), 280);
    }, 2400);
    return () => clearInterval(id);
  }, [autoRotate, palette, heroModel]);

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

  const currentVariant = VARIANTS.find((v) => v.key === activeVariant);

  return (
    <div className="min-h-screen bg-background flex flex-col" style={{ paddingBottom: "56px" }}>
      <TopBar />

      <div className="flex-1 flex flex-col lg:flex-row overflow-hidden">
        {/* Left column — 60% vehicle view */}
        <div className="flex-1 flex flex-col lg:border-r border-outline-variant overflow-y-auto">
          {/* Hero image. Backdrop is tinted with the active colour swatch so
              the colour change is always visible — even when the CDN has no
              colour-specific banner. */}
          <div
            className="relative flex-1 group/hero"
            style={{ minHeight: "420px", background: backdrop }}
            aria-label="360 degree vehicle view"
            onMouseEnter={() => setAutoRotate(false)}
          >
            {!imageFailed ? (
              <Image
                key={`${modelId}-${activeColor}-${angleIndex}`}
                src={heroImage}
                alt={`${heroModel.displayName} — ${currentColor?.label ?? "default"}`}
                fill
                unoptimized
                priority
                className={cn(
                  "object-contain object-center transition-all duration-500",
                  isRotating ? "opacity-30 scale-95" : "opacity-100 scale-110",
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

            {/* 360 VIEW badge — rotate L/R cycles through angle keys.
                Single-angle models show a passive "VIEW" badge instead of
                disabled-arrow chrome. */}
            {heroModel.angles.length >= 2 ? (
              <div className="absolute bottom-unit-md left-1/2 -translate-x-1/2 flex items-center gap-unit-sm bg-surface-container/90 border border-outline-variant rounded-full px-unit-md py-unit-sm backdrop-blur-sm">
                <button
                  onClick={rotateLeft}
                  aria-label="Previous angle"
                  className="text-on-surface-variant hover:text-primary transition-colors"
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
                  className="text-on-surface-variant hover:text-primary transition-colors"
                  data-testid="concierge-rotate-right"
                >
                  <span className="material-symbols-outlined text-[18px]" aria-hidden="true">rotate_right</span>
                </button>
              </div>
            ) : (
              <div className="absolute bottom-unit-md left-1/2 -translate-x-1/2 flex items-center gap-unit-sm bg-surface-container/90 border border-outline-variant rounded-full px-unit-md py-unit-sm backdrop-blur-sm">
                <span className="font-mono text-label-mono text-on-surface-variant tracking-widest">
                  HERO VIEW
                </span>
              </div>
            )}
          </div>

          {/* Color palette + selected variant row */}
          <div className="flex flex-col sm:flex-row gap-unit-md px-unit-lg py-unit-md border-t border-outline-variant bg-surface-container-lowest">
            {/* Color palette */}
            <div className="flex-1">
              <div className="flex items-center justify-between mb-unit-sm">
                <p className="font-mono text-label-mono text-on-surface-variant uppercase tracking-widest">
                  COLOR PALETTE · {palette.colors.length} options
                </p>
                <button
                  onClick={() => setAutoRotate((v) => !v)}
                  aria-pressed={autoRotate}
                  data-testid="concierge-auto-rotate"
                  className={cn(
                    "flex items-center gap-1 font-mono text-[10px] uppercase tracking-widest px-2 py-[3px] rounded-full border transition-colors",
                    autoRotate
                      ? "bg-primary/15 border-primary/50 text-primary"
                      : "border-outline-variant text-on-surface-variant hover:text-on-surface",
                  )}
                  title={autoRotate ? "Pause auto-cycle" : "Auto-cycle colours"}
                >
                  <span className="material-symbols-outlined text-[12px]" aria-hidden="true">
                    {autoRotate ? "pause_circle" : "play_circle"}
                  </span>
                  {autoRotate ? "AUTO" : "MANUAL"}
                </button>
              </div>
              <div className="flex items-center flex-wrap gap-unit-sm">
                {palette.colors.map((color) => {
                  const isActive = activeColor === color.key;
                  return (
                    <button
                      key={color.key}
                      onClick={() => {
                        setActiveColor(color.key);
                        setAutoRotate(false);
                        setIsRotating(true);
                        setImageFailed(false);
                        setTimeout(() => setIsRotating(false), 280);
                      }}
                      aria-label={color.label}
                      aria-pressed={isActive}
                      data-testid={`concierge-color-${color.key}`}
                      className={cn(
                        "relative w-8 h-8 rounded-full border-2 transition-all",
                        isActive
                          ? "border-primary scale-110 shadow-glow"
                          : "border-outline-variant/40 hover:border-outline scale-100 hover:scale-105",
                      )}
                      style={{ backgroundColor: color.hex }}
                    >
                      {color.imageKey && (
                        <span
                          className="absolute -bottom-0.5 -right-0.5 w-2 h-2 rounded-full bg-primary border border-surface"
                          aria-hidden="true"
                          title="Colour-specific banner available"
                        />
                      )}
                    </button>
                  );
                })}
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
