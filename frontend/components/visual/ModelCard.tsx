"use client";

/**
 * ModelCard — full sales-funnel layout for a model_card visual payload.
 *
 * Order (top to bottom):
 *   1. Hero image (16:7 banner via Scene7) with onError fallback
 *   2. Title row: display name + tagline + powertrain badge
 *   3. Quick-stats strip: starting price · range/mileage · segment
 *   4. Variant picker (driven by data.variants)
 *   5. Color swatch row (driven by data.colors)
 *   6. EMI mini-quote (computed from starting_price_inr + standard formula)
 *   7. CTAs: Book a test drive (filled primary), Reserve this vehicle (gated)
 *
 * Empty-data resilience:
 *   - If a field is missing, that section is omitted rather than rendered blank.
 *   - The hero image falls back to a Tata-branded placeholder on 404.
 *   - Variants/colors fall back to a small default set when none provided.
 */

import { useState, useMemo } from "react";
import Image from "next/image";
import { cn } from "@/lib/cn";
import { scene7Url, PLACEHOLDER_IMAGE } from "@/lib/scene7";
import VariantPicker from "./VariantPicker";
import ColorSwatchRow from "./ColorSwatchRow";

const FALLBACK_VARIANTS = [{ name: "Standard" }];
const FALLBACK_COLORS = [
  { name: "Pristine White", swatch_hex: "#F4F4F4" },
  { name: "Cosmic Black", swatch_hex: "#101820" },
  { name: "Empowered Oxide", swatch_hex: "#3A4A55" },
  { name: "Flame Red", swatch_hex: "#A00020" },
];

interface VariantEntry {
  name: string;
  ex_showroom_inr?: number | null;
  highlight?: string;
}

interface ColorEntry {
  name: string;
  swatch_hex: string;
}

interface ModelCardData {
  model_id?: string;
  display_name?: string;
  tagline?: string;
  tagline_long?: string;
  segment?: string;
  body_style?: string;
  powertrain?: string;
  starting_price_inr?: number | null;
  hero_image_key?: string;
  battery_kwh_options?: number[] | null;
  claimed_range_km?: number[] | null;
  variants?: VariantEntry[] | string[] | null;
  colors?: ColorEntry[] | null;
  key_features?: string[] | null;
  gallery_image_urls?: string[] | null;
  selected_variant?: { name?: string; features?: string[] } | null;
  on_road_price?: {
    city?: string;
    ex_showroom_inr?: number;
    on_road_inr?: number;
  } | null;
  fit_reason?: string;
  details_url?: string;
  book_url?: string;
  [key: string]: unknown;
}

interface ModelCardProps {
  data: ModelCardData;
  onSendTurn?: (text: string) => void;
}

function formatInr(n: number | null | undefined): string {
  if (n == null || !Number.isFinite(n)) return "—";
  if (n >= 10_000_000) return `₹${(n / 10_000_000).toFixed(2)} Cr`;
  if (n >= 100_000) return `₹${(n / 100_000).toFixed(2)} L`;
  return `₹${n.toLocaleString("en-IN")}`;
}

function normalizeVariants(input: ModelCardData["variants"]): VariantEntry[] {
  if (!input || (Array.isArray(input) && input.length === 0)) {
    return FALLBACK_VARIANTS;
  }
  return (input as Array<string | VariantEntry>).map((v) =>
    typeof v === "string" ? { name: v } : v,
  );
}

function rangeLabel(data: ModelCardData): string | null {
  const r = data.claimed_range_km;
  if (Array.isArray(r) && r.length) {
    return r.length > 1
      ? `${Math.min(...r)}–${Math.max(...r)} km range`
      : `${r[0]} km range`;
  }
  return null;
}

function batteryLabel(data: ModelCardData): string | null {
  const b = data.battery_kwh_options;
  if (Array.isArray(b) && b.length) {
    return b.length > 1
      ? `${Math.min(...b)}–${Math.max(...b)} kWh`
      : `${b[0]} kWh`;
  }
  return null;
}

function computeEmi(principalInr: number, ratePctYear = 8.85, years = 7): number {
  const months = years * 12;
  const r = ratePctYear / 12 / 100;
  if (r === 0) return Math.round(principalInr / months);
  return Math.round(
    (principalInr * r * Math.pow(1 + r, months)) / (Math.pow(1 + r, months) - 1),
  );
}

export default function ModelCard({ data, onSendTurn }: ModelCardProps) {
  const modelId = data.model_id ?? "";
  const displayName =
    data.display_name ?? modelId.replace(/_/g, " ").toUpperCase();
  const tagline = data.tagline;
  const taglineLong = data.tagline_long;
  const keyFeatures = useMemo(
    () => (data.key_features ?? []).slice(0, 6),
    [data.key_features],
  );
  const galleryUrls = useMemo(
    () => (data.gallery_image_urls ?? []).slice(0, 3),
    [data.gallery_image_urls],
  );
  const variants = useMemo(() => normalizeVariants(data.variants), [data.variants]);
  const colors = useMemo(
    () => (data.colors?.length ? data.colors : FALLBACK_COLORS),
    [data.colors],
  );

  const [selectedVariant, setSelectedVariant] = useState(
    data.selected_variant?.name ?? variants[0].name,
  );
  const [selectedColor, setSelectedColor] = useState(colors[0].name);
  const [heroFailed, setHeroFailed] = useState(false);

  const heroUrl = data.hero_image_key
    ? scene7Url(data.hero_image_key, "$BA-1920-925-D$")
    : PLACEHOLDER_IMAGE;

  const exShowroom =
    data.on_road_price?.ex_showroom_inr ?? data.starting_price_inr ?? null;
  const onRoad = data.on_road_price?.on_road_inr ?? null;
  const priceCity = data.on_road_price?.city;

  // EMI default basis: down payment 20%, 7yr @ 8.85% fixed (Tata Capital baseline)
  const principal = exShowroom ? Math.round(exShowroom * 0.8) : 0;
  const emi = principal > 0 ? computeEmi(principal) : 0;

  function handleVariantChange(variant: string) {
    setSelectedVariant(variant);
    onSendTurn?.(`Configure ${displayName} ${variant} variant`);
  }
  function handleColorChange(colorName: string) {
    setSelectedColor(colorName);
    onSendTurn?.(`Show me ${displayName} in ${colorName}`);
  }
  function handleTestDrive() {
    onSendTurn?.(`Book me a test drive for the ${displayName} ${selectedVariant}`);
  }
  function handleReserve() {
    onSendTurn?.(
      `I want to reserve the ${displayName} ${selectedVariant} in ${selectedColor}`,
    );
  }

  const powertrainLabel = data.powertrain
    ? data.powertrain.toLowerCase().includes("ev") || data.powertrain.toUpperCase() === "EV"
      ? "Electric"
      : data.powertrain
    : null;

  const quickStats: { label: string; value: string }[] = [];
  if (exShowroom)
    quickStats.push({ label: "Ex-showroom", value: formatInr(exShowroom) });
  if (data.segment)
    quickStats.push({ label: "Segment", value: data.segment.replace(/_/g, " ") });
  const r = rangeLabel(data);
  if (r) quickStats.push({ label: "Range", value: r });
  const b = batteryLabel(data);
  if (b) quickStats.push({ label: "Battery", value: b });
  if (data.body_style) quickStats.push({ label: "Body", value: data.body_style });

  return (
    <article
      className={cn(
        "bg-surface-container-lowest border border-outline-variant rounded-lg",
        "overflow-hidden flex flex-col",
      )}
    >
      {/* 1 — Hero image. Unified cyan-tinted radial backdrop so this card
          reads as part of the same design system as /explore featured and
          /concierge hero. */}
      <div
        className="relative w-full aspect-[16/7] overflow-hidden"
        style={{
          background:
            "radial-gradient(ellipse at 50% 60%, rgba(103,232,249,0.10) 0%, rgba(14,20,25,0.95) 65%, #0E1419 100%)",
        }}
      >
        <Image
          src={heroFailed ? PLACEHOLDER_IMAGE : heroUrl}
          alt={`${displayName} hero`}
          fill
          className="object-cover"
          sizes="(max-width: 1024px) 100vw, 80vw"
          onError={() => setHeroFailed(true)}
          unoptimized
        />
        {powertrainLabel && (
          <span
            className={cn(
              "absolute top-unit-md left-unit-md",
              "font-mono text-label-mono uppercase tracking-wider",
              "px-2.5 py-1 rounded-full",
              powertrainLabel === "Electric"
                ? "bg-secondary-container text-on-secondary-container"
                : "bg-surface-container-low text-on-surface-variant border border-outline-variant",
            )}
          >
            {powertrainLabel}
          </span>
        )}
      </div>

      {/* Gallery thumbnails (up to 3 scraped images, below hero) */}
      {galleryUrls.length > 1 && (
        <div
          className="flex gap-1 px-1 pb-1 bg-surface-container overflow-x-auto"
          aria-label="Gallery thumbnails"
          data-testid="gallery-thumbnails"
        >
          {galleryUrls.map((url, idx) => (
            <div
              key={idx}
              className="relative shrink-0 w-24 h-14 bg-surface-container-low rounded overflow-hidden"
            >
              <Image
                src={url}
                alt={`${displayName} gallery ${idx + 1}`}
                fill
                className="object-cover"
                sizes="96px"
                unoptimized
                data-testid="gallery-thumb"
              />
            </div>
          ))}
        </div>
      )}

      <div className="p-unit-lg flex flex-col gap-unit-md">
        {/* 2 — Title + tagline */}
        <header className="flex flex-col gap-[2px]">
          <h2 className="font-display text-headline-lg text-on-surface leading-tight">
            {displayName}
          </h2>
          {tagline && (
            <p className="font-body text-body-md text-on-surface-variant">
              {tagline}
            </p>
          )}
          {taglineLong && (
            <p
              className={cn(
                "font-display font-bold text-body-lg text-on-surface",
                "italic border-l-4 border-primary pl-unit-md mt-unit-xs",
              )}
              data-testid="tagline-long"
            >
              &ldquo;{taglineLong}&rdquo;
            </p>
          )}
          {data.fit_reason && (
            <p className="font-body text-body-sm text-on-surface-variant italic mt-unit-xs">
              {data.fit_reason}
            </p>
          )}
        </header>

        {/* 3 — Quick-stats strip */}
        {quickStats.length > 0 && (
          <dl className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-unit-sm bg-surface-container-low border border-outline-variant rounded-md p-unit-md">
            {quickStats.map((stat) => (
              <div key={stat.label} className="flex flex-col gap-[2px]">
                <dt className="font-mono text-label-mono uppercase tracking-wider text-on-surface-variant">
                  {stat.label}
                </dt>
                <dd className="font-mono text-body-md text-on-surface">
                  {stat.value}
                </dd>
              </div>
            ))}
          </dl>
        )}

        {/* 3b — Key features list (up to 6) */}
        {keyFeatures.length > 0 && (
          <section aria-label="Key features" data-testid="key-features-section">
            <p className="font-mono text-label-mono text-on-surface-variant uppercase tracking-wider mb-unit-xs">
              Highlights
            </p>
            <ul className="grid grid-cols-1 sm:grid-cols-2 gap-[6px]">
              {keyFeatures.map((feat) => (
                <li
                  key={feat}
                  className="flex items-start gap-unit-xs font-body text-body-sm text-on-surface"
                  data-testid="key-feature-item"
                >
                  <span className="text-primary mt-[2px] shrink-0" aria-hidden="true">
                    &#10003;
                  </span>
                  {feat}
                </li>
              ))}
            </ul>
          </section>
        )}

        {/* 4 — Variant picker */}
        {variants.length > 0 && (
          <section className="flex flex-col gap-unit-xs">
            <p className="font-mono text-label-mono text-on-surface-variant uppercase tracking-wider">
              Variant
            </p>
            <VariantPicker
              variants={variants.map((v) => v.name)}
              selected={selectedVariant}
              onChange={handleVariantChange}
            />
          </section>
        )}

        {/* 5 — Colour swatch row */}
        {colors.length > 0 && (
          <section className="flex flex-col gap-unit-xs">
            <p className="font-mono text-label-mono text-on-surface-variant uppercase tracking-wider">
              Colour · {selectedColor}
            </p>
            <ColorSwatchRow
              colors={colors.map((c) => c.swatch_hex)}
              selected={
                colors.find((c) => c.name === selectedColor)?.swatch_hex ??
                colors[0].swatch_hex
              }
              onChange={(hex) => {
                const matched = colors.find((c) => c.swatch_hex === hex);
                if (matched) handleColorChange(matched.name);
              }}
            />
          </section>
        )}

        {/* 6 — EMI mini-quote */}
        {emi > 0 && (
          <section className="bg-surface-container-low border border-outline-variant rounded-md p-unit-md flex items-baseline justify-between gap-unit-md">
            <div className="flex flex-col">
              <p className="font-mono text-label-mono text-on-surface-variant uppercase tracking-wider">
                EMI · Tata Capital
              </p>
              <p className="font-display text-headline-lg text-primary leading-none">
                {formatInr(emi)}/mo
              </p>
            </div>
            <p className="font-mono text-body-sm text-on-surface-variant text-right">
              20% down · 7 yrs · 8.85% fixed
            </p>
          </section>
        )}

        {/* On-road price line (only when LLM/tool returned a city-specific quote) */}
        {onRoad && (
          <p className="font-mono text-body-sm text-on-surface-variant">
            On-road {priceCity ? `· ${priceCity}` : ""}:{" "}
            <span className="text-on-surface">{formatInr(onRoad)}</span>
          </p>
        )}

        {/* 7 — CTAs */}
        <div className="flex flex-col sm:flex-row gap-unit-sm pt-unit-sm">
          <button
            type="button"
            onClick={handleTestDrive}
            className={cn(
              "flex-1 px-unit-md py-unit-sm rounded",
              "bg-primary text-on-primary font-body font-semibold",
              "hover:bg-primary-container hover:text-on-primary-container",
              "focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2",
              "transition-colors",
            )}
          >
            Book a test drive
          </button>
          <button
            type="button"
            onClick={handleReserve}
            className={cn(
              "flex-1 px-unit-md py-unit-sm rounded",
              "border border-outline-variant text-primary font-body font-semibold",
              "hover:bg-surface-container-low",
              "focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2",
              "transition-colors",
            )}
          >
            Reserve this vehicle
          </button>
        </div>
      </div>
    </article>
  );
}
