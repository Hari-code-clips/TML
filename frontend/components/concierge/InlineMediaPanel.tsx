"use client";

/**
 * InlineMediaPanel — renders media content inside a concierge transcript bubble.
 *
 * Mounted above the text content within the bubble.
 *
 * Handled types:
 *   model_card     — hero Scene7 image at $BA-1920-925-D$ quality, 16:7 aspect,
 *                    with model name + tagline overlaid bottom-left.
 *   generated_image — 3-column grid of generated images with ProvenancePill.
 *   trip_map        — static_map_url thumbnail.
 *   others          — nothing (right panel handles them).
 */

import Image from "next/image";
import { useState } from "react";
import { scene7Url, PLACEHOLDER_IMAGE } from "@/lib/scene7";
import type { VisualPayload } from "@/lib/types";

interface InlineMediaPanelProps {
  visualPayload: VisualPayload;
}

// ---------------------------------------------------------------------------
// Model card hero
// ---------------------------------------------------------------------------

function ModelCardHero({ data }: { data: Record<string, unknown> }) {
  const [failed, setFailed] = useState(false);
  const heroKey = (data.hero_image_key as string | undefined) ?? "";
  const displayName =
    (data.display_name as string | undefined) ??
    ((data.model_id as string | undefined) ?? "").replace(/_/g, " ").toUpperCase();
  const taglineLong = (data.tagline_long as string | undefined) ?? (data.tagline as string | undefined);

  const heroUrl = heroKey
    ? scene7Url(heroKey, "$BA-1920-925-D$")
    : PLACEHOLDER_IMAGE;

  return (
    <div
      className="relative w-full rounded-md overflow-hidden bg-surface-container"
      style={{ aspectRatio: "16 / 7" }}
      data-testid="inline-model-hero"
    >
      <Image
        src={failed ? PLACEHOLDER_IMAGE : heroUrl}
        alt={`${displayName} hero image`}
        fill
        className="object-cover"
        sizes="400px"
        onError={() => setFailed(true)}
        loading="eager"
        decoding="async"
        unoptimized
      />
      {/* Gradient overlay for text legibility */}
      <div
        className="absolute inset-0"
        style={{
          background:
            "linear-gradient(to top, rgba(10,15,18,0.85) 0%, transparent 55%)",
        }}
        aria-hidden="true"
      />
      {/* Overlaid text */}
      <div className="absolute bottom-0 left-0 right-0 p-unit-md">
        <p className="font-display font-extrabold text-on-surface text-body-md leading-tight">
          {displayName}
        </p>
        {taglineLong && (
          <p className="font-mono text-[10px] text-primary uppercase tracking-widest mt-[2px]">
            {taglineLong}
          </p>
        )}
      </div>
    </div>
  );
}

// ---------------------------------------------------------------------------
// Generated images grid
// ---------------------------------------------------------------------------

function GeneratedImagesGrid({ data }: { data: Record<string, unknown> }) {
  const images = (data.images as Array<{ url: string; prompt?: string }>) ?? [];
  if (images.length === 0) return null;

  return (
    <div
      className="grid gap-1 rounded-md overflow-hidden"
      style={{ gridTemplateColumns: `repeat(${Math.min(images.length, 3)}, 1fr)` }}
      data-testid="inline-generated-images"
    >
      {images.slice(0, 3).map((img, idx) => (
        <div key={idx} className="relative aspect-square bg-surface-container">
          <Image
            src={img.url}
            alt={img.prompt ?? `Generated image ${idx + 1}`}
            fill
            className="object-cover"
            sizes="140px"
            loading="eager"
            decoding="async"
            unoptimized
            onError={(e) => {
              (e.currentTarget as HTMLImageElement).src = PLACEHOLDER_IMAGE;
            }}
          />
          {/* Minimal provenance label */}
          <div className="absolute bottom-0 left-0 right-0 px-1 py-[2px] bg-surface-container/80">
            <span className="font-mono text-[8px] text-on-surface-variant uppercase tracking-widest">
              AI
            </span>
          </div>
        </div>
      ))}
    </div>
  );
}

// ---------------------------------------------------------------------------
// Trip map thumbnail
// ---------------------------------------------------------------------------

function TripMapThumb({ data }: { data: Record<string, unknown> }) {
  const mapUrl = (data.static_map_url as string | undefined) ?? "";
  const [failed, setFailed] = useState(false);

  if (!mapUrl) return null;

  return (
    <div
      className="relative w-full rounded-md overflow-hidden bg-surface-container"
      style={{ aspectRatio: "16 / 7" }}
      data-testid="inline-trip-map"
    >
      <Image
        src={failed ? PLACEHOLDER_IMAGE : mapUrl}
        alt="Trip route map"
        fill
        className="object-cover"
        sizes="400px"
        onError={() => setFailed(true)}
        loading="eager"
        decoding="async"
        unoptimized
      />
    </div>
  );
}

// ---------------------------------------------------------------------------
// Main component
// ---------------------------------------------------------------------------

export default function InlineMediaPanel({ visualPayload }: InlineMediaPanelProps) {
  const { type, data } = visualPayload;

  if (type === "model_card") {
    return <ModelCardHero data={data} />;
  }

  if (type === "generated_image") {
    return <GeneratedImagesGrid data={data} />;
  }

  if (type === "trip_map") {
    return <TripMapThumb data={data} />;
  }

  // All other types are handled by the right panel — render nothing inline
  return null;
}
