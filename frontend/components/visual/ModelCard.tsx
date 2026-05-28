"use client";

/**
 * ModelCard — hero card for model_card visual payload.
 * UI.md §4.2: left panel in /concierge Stitch S2.
 *
 * - Hero image via Scene7 (BA preset).
 * - Display name, variant subtitle.
 * - VariantPicker + ColorSwatchRow below image.
 * - On-road price strip, right-aligned.
 * - On swatch/variant change: fires a new turn to configure_variant.
 */

import { useState } from "react";
import Image from "next/image";
import { cn } from "@/lib/cn";
import { scene7Url, modelImageKey } from "@/lib/scene7";
import VariantPicker from "./VariantPicker";
import ColorSwatchRow from "./ColorSwatchRow";

const DEFAULT_VARIANTS = ["Pure", "Adventure", "Empowered", "Empowered X"];
const DEFAULT_COLORS = ["#f7f7f7", "#101820", "#a00020", "#1467b3"];

interface ModelCardData {
  model_id?: string;
  display_name?: string;
  variant?: string;
  hero_image_key?: string;
  image_key?: string;
  starting_price_inr?: number;
  on_road_inr?: number;
  ex_showroom_inr?: number;
  city?: string;
  powertrain?: string;
  [key: string]: unknown;
}

interface ModelCardProps {
  data: ModelCardData;
  onSendTurn?: (text: string) => void;
}

export default function ModelCard({ data, onSendTurn }: ModelCardProps) {
  const modelId = data.model_id ?? "";
  const displayName = data.display_name ?? modelId.replace(/_/g, " ").toUpperCase();
  const startingPrice = data.on_road_inr ?? data.starting_price_inr ?? 0;
  const city = data.city ?? "";

  // Resolve the Scene7 image key
  const imageKey =
    data.hero_image_key ??
    data.image_key ??
    modelImageKey(modelId);

  const heroUrl = scene7Url(imageKey, "$BA-1920-925-D$");

  // Controlled state for variant + color selectors
  const [selectedVariant, setSelectedVariant] = useState(
    data.variant ?? DEFAULT_VARIANTS[0],
  );
  const [selectedColor, setSelectedColor] = useState(DEFAULT_COLORS[0]);

  function handleVariantChange(variant: string) {
    setSelectedVariant(variant);
    onSendTurn?.(`Show ${displayName} in ${variant} variant`);
  }

  function handleColorChange(color: string) {
    setSelectedColor(color);
    onSendTurn?.(`Show ${displayName} in ${color} colour`);
  }

  return (
    <div
      className={cn(
        "bg-surface-container-lowest border border-outline-variant rounded-lg p-unit-lg",
        "flex flex-col gap-unit-md",
      )}
    >
      {/* Hero image */}
      <div className="relative w-full rounded-md overflow-hidden bg-surface-container aspect-[16/7]">
        <Image
          src={heroUrl}
          alt={`${displayName} hero`}
          fill
          className="object-cover"
          sizes="(max-width: 1024px) 100vw, 50vw"
          unoptimized
        />
      </div>

      {/* Title row */}
      <div className="flex items-start justify-between gap-unit-sm">
        <div>
          <h2 className="font-display text-headline-lg text-on-surface leading-tight">
            {displayName}
          </h2>
          <p className="font-body text-body-md text-on-surface-variant mt-[2px]">
            {selectedVariant}
          </p>
        </div>

        {/* Price strip */}
        {startingPrice > 0 && (
          <div className="text-right shrink-0">
            <p className="font-mono text-label-mono text-on-surface-variant uppercase tracking-wider">
              {city ? `On-road · ${city}` : "Starting price"}
            </p>
            <p className="font-mono text-headline-sm text-primary mt-[2px]">
              ₹{startingPrice.toLocaleString("en-IN")}
            </p>
          </div>
        )}
      </div>

      {/* Variant picker */}
      <div className="space-y-unit-xs">
        <p className="font-body text-label-mono text-on-surface-variant uppercase tracking-wider">
          Variant
        </p>
        <VariantPicker
          variants={DEFAULT_VARIANTS}
          selected={selectedVariant}
          onChange={handleVariantChange}
        />
      </div>

      {/* Color swatch row */}
      <div className="space-y-unit-xs">
        <p className="font-body text-label-mono text-on-surface-variant uppercase tracking-wider">
          Colour
        </p>
        <ColorSwatchRow
          colors={DEFAULT_COLORS}
          selected={selectedColor}
          onChange={handleColorChange}
        />
      </div>
    </div>
  );
}
