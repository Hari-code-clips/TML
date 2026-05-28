"use client";

/**
 * /visualize — AI Visualization batch page.
 * Matches screenshot 11.18.50: 3-image grid with MODEL V4.2 badges,
 * action row, generation parameters.
 */

import TopBar from "@/components/design-system/TopBar";
import BottomUtilityBar from "@/components/design-system/BottomUtilityBar";
import { cn } from "@/lib/cn";

// ---------------------------------------------------------------------------
// Demo batch data
// ---------------------------------------------------------------------------

const BATCH_IMAGES = [
  {
    id: "S3.B1.001",
    src: "https://s7ap1.scene7.com/is/image/tatamotors/curvv-ev-01?$T1x1-L$&fmt=webp",
    badge: "MODEL V4.2",
  },
  {
    id: "S3.B1.002",
    src: "https://s7ap1.scene7.com/is/image/tatamotors/nexon-ev-01?$T1x1-L$&fmt=webp",
    badge: "MODEL V4.2",
  },
  {
    id: "S3.B1.003",
    src: "https://s7ap1.scene7.com/is/image/tatamotors/harrier-ev-01?$T1x1-L$&fmt=webp",
    badge: "MODEL V4.2",
  },
];

const GEN_PARAMS = [
  { label: "PROMPT STRENGTH", value: "0.82" },
  { label: "NOISE FILTER",    value: "0.14" },
  { label: "STYLE RATIO",     value: "0.65" },
  { label: "COMPUTE TIME",    value: "4.2s" },
];

// ---------------------------------------------------------------------------
// Page
// ---------------------------------------------------------------------------

export default function VisualizePage() {
  return (
    <div className="min-h-screen bg-background flex flex-col" style={{ paddingBottom: "56px" }}>
      <TopBar />

      <main className="flex-1 px-unit-lg py-unit-lg space-y-unit-lg max-w-container mx-auto w-full">

        {/* Saved banner */}
        <div className="flex items-center justify-between bg-surface-container-low border border-outline-variant rounded-xl px-unit-md py-unit-sm">
          <div className="flex items-center gap-unit-sm">
            <span className="material-symbols-outlined text-status-success text-[18px]" aria-hidden="true">check_circle</span>
            <span className="font-mono text-label-mono text-on-surface uppercase tracking-widest">
              SAVED TO SHOWROOM PORTFOLIO
            </span>
          </div>
          <button className="font-mono text-label-mono text-primary border border-primary/40 rounded px-unit-md py-[6px] hover:bg-primary/10 transition-colors tracking-wider flex items-center gap-unit-xs">
            VIEW PORTFOLIO
            <span className="material-symbols-outlined text-[14px]" aria-hidden="true">arrow_forward</span>
          </button>
        </div>

        {/* Title + action row */}
        <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-unit-md">
          <div>
            <p className="font-mono text-label-mono text-status-success uppercase tracking-widest mb-unit-xs">
              ● SYSTEM STATUS: OPTIMAL
            </p>
            <h1 className="font-display font-extrabold text-on-surface" style={{ fontSize: "clamp(28px, 4vw, 48px)", lineHeight: 1.1 }}>
              AI VISUALIZATION
            </h1>
            <h2 className="font-display font-extrabold text-primary" style={{ fontSize: "clamp(22px, 3.5vw, 36px)", lineHeight: 1.2 }}>
              S3 BATCH 1
            </h2>
          </div>

          {/* Action buttons */}
          <div className="flex items-center gap-unit-sm flex-wrap">
            <button className="flex items-center gap-unit-xs px-unit-md py-unit-sm border border-outline-variant text-on-surface rounded font-mono text-label-mono tracking-wider hover:border-primary/50 transition-colors">
              <span className="material-symbols-outlined text-[16px]" aria-hidden="true">refresh</span>
              REGENERATE
            </button>
            <button className="flex items-center gap-unit-xs px-unit-md py-unit-sm border border-outline-variant text-on-surface rounded font-mono text-label-mono tracking-wider hover:border-primary/50 transition-colors">
              <span className="material-symbols-outlined text-[16px]" aria-hidden="true">landscape</span>
              DIFFERENT SCENE
            </button>
            <button className="flex items-center gap-unit-xs px-unit-md py-unit-sm bg-primary text-on-primary rounded font-mono text-label-mono tracking-wider hover:shadow-glow transition-all">
              <span className="material-symbols-outlined text-[16px]" aria-hidden="true">save</span>
              SAVE BATCH
            </button>
            <button aria-label="Share" className="w-9 h-9 flex items-center justify-center border border-outline-variant rounded text-on-surface-variant hover:text-primary hover:border-primary/50 transition-colors">
              <span className="material-symbols-outlined text-[18px]" aria-hidden="true">share</span>
            </button>
            <button aria-label="Email" className="w-9 h-9 flex items-center justify-center border border-outline-variant rounded text-on-surface-variant hover:text-primary hover:border-primary/50 transition-colors">
              <span className="material-symbols-outlined text-[18px]" aria-hidden="true">email</span>
            </button>
          </div>
        </div>

        {/* 3-image grid */}
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-unit-md">
          {BATCH_IMAGES.map((img) => (
            <div
              key={img.id}
              className="relative rounded-xl overflow-hidden bg-surface-container-high border border-outline-variant"
              style={{ aspectRatio: "4/3" }}
            >
              {/* Fallback dark background if image fails */}
              <div
                className="absolute inset-0"
                style={{ background: "linear-gradient(135deg, #0E1419 0%, #1A232A 100%)" }}
                aria-hidden="true"
              />
              <img
                src={img.src}
                alt={`AI visualization ${img.id}`}
                className="absolute inset-0 w-full h-full object-cover"
                onError={(e) => { (e.currentTarget as HTMLImageElement).style.display = "none"; }}
              />
              {/* Badges */}
              <div className="absolute top-unit-sm left-unit-sm flex flex-col gap-[4px]">
                <span className="font-mono text-[10px] text-on-primary bg-primary/90 px-[6px] py-[3px] rounded tracking-widest">
                  ● {img.badge}
                </span>
                <span className="font-mono text-[10px] text-on-surface bg-surface-container/90 px-[6px] py-[3px] rounded tracking-widest">
                  {img.id}
                </span>
              </div>
            </div>
          ))}
        </div>

        {/* Generation parameters row */}
        <div className="flex flex-col sm:flex-row gap-unit-md">
          <div className="flex-1 bg-surface-container-low border border-outline-variant rounded-xl p-unit-md">
            <div className="flex items-center justify-between mb-unit-md">
              <h3 className="font-mono text-label-mono text-on-surface uppercase tracking-widest">GENERATION PARAMETERS</h3>
              <span className="font-mono text-[11px] text-on-surface-variant">SEED: 88294401</span>
            </div>
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-unit-md">
              {GEN_PARAMS.map((param) => (
                <div key={param.label}>
                  <p className="font-mono text-[10px] text-on-surface-variant uppercase tracking-wider">{param.label}</p>
                  <p className="font-mono font-bold text-body-md text-on-surface mt-[2px]">{param.value}</p>
                </div>
              ))}
            </div>
          </div>

          {/* Batch Integrity */}
          <div className="w-full sm:w-48 bg-surface-container-low border border-outline-variant rounded-xl p-unit-md flex flex-col items-center justify-center text-center gap-unit-xs">
            <p className="font-mono text-label-mono text-on-surface-variant uppercase tracking-wider">BATCH INTEGRITY</p>
            <p className="font-display font-extrabold text-on-surface" style={{ fontSize: "32px" }}>98.2%</p>
            <div className="w-full h-1.5 bg-surface-container-high rounded-full overflow-hidden">
              <div className="h-full bg-status-success rounded-full" style={{ width: "98.2%" }} />
            </div>
          </div>
        </div>
      </main>

      <BottomUtilityBar />
    </div>
  );
}
