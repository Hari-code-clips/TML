"use client";

/**
 * /ev-trip — EV trip planning. Map-dominant 2/3 + 1/3 right panel.
 * Matches screenshot 11.19.42: dark topo map, cyan dashed route, Journey Timeline.
 */

import { useEffect, useRef, useCallback, useState } from "react";
import TopBar from "@/components/design-system/TopBar";
import BottomUtilityBar from "@/components/design-system/BottomUtilityBar";
import { createSession } from "@/lib/api";
import { useConversationStore } from "@/lib/store";
import { useTurnStream } from "@/lib/useTurnStream";
import { cn } from "@/lib/cn";

// ---------------------------------------------------------------------------
// Static demo data (matches screenshot)
// ---------------------------------------------------------------------------

const JOURNEY_STOPS = [
  {
    id: "hyd",
    name: "Hyderabad (Start)",
    type: "start" as const,
    detail: "Departing at 11:15 · 92% SOC",
    color: "#E6EEF2",
    dot: "bg-on-surface",
  },
  {
    id: "kurnool",
    name: "Kurnool Hypercharge",
    type: "charger" as const,
    detail: "Arrive: 14:20 (68% SOC)",
    charge: "Charge 15m → 85% SOC",
    badge: "FAST",
    color: "#67E8F9",
    dot: "bg-primary",
  },
  {
    id: "anantapur",
    name: "Anantapur Supercharger",
    type: "charger" as const,
    detail: "Arrive: 17:10 (24% SOC)",
    charge: "Charge 25m → 65% SOC",
    badge: "ULTRA",
    color: "#FB923C",
    dot: "bg-alert",
  },
  {
    id: "blr",
    name: "Bengaluru City Center",
    type: "end" as const,
    detail: "Estimated 19:45 · 12% SOC",
    color: "#34D399",
    dot: "bg-status-success",
  },
];

// ---------------------------------------------------------------------------
// SVG Route map placeholder (dark topo-style)
// ---------------------------------------------------------------------------

function RouteMapPlaceholder() {
  return (
    <div
      className="relative w-full h-full min-h-[500px] rounded-xl overflow-hidden"
      style={{
        background: "radial-gradient(ellipse at center, #0E2030 0%, #0A0F12 70%)",
      }}
      aria-label="EV route map Hyderabad to Bengaluru"
    >
      {/* Topographic grid lines via SVG */}
      <svg
        className="absolute inset-0 w-full h-full opacity-20"
        viewBox="0 0 800 600"
        preserveAspectRatio="xMidYMid slice"
        aria-hidden="true"
      >
        {/* Topo contour lines */}
        {[80, 140, 200, 260, 320, 380, 440, 500].map((y) => (
          <path
            key={y}
            d={`M 0 ${y} Q 200 ${y - 30} 400 ${y + 20} Q 600 ${y + 50} 800 ${y - 10}`}
            fill="none"
            stroke="#3A4A53"
            strokeWidth="1"
          />
        ))}
        {/* Road network */}
        <path d="M 400 50 Q 380 200 390 350 Q 400 450 410 550" fill="none" stroke="#3A4A53" strokeWidth="3" />
        <path d="M 100 150 Q 250 180 400 350 Q 550 450 700 400" fill="none" stroke="#3A4A53" strokeWidth="2" />
        <path d="M 200 50 Q 350 120 500 200 Q 650 280 750 300" fill="none" stroke="#3A4A53" strokeWidth="1.5" />

        {/* City glow spots */}
        <circle cx="395" cy="80"  r="12" fill="#67E8F9" opacity="0.6" />
        <circle cx="395" cy="80"  r="24" fill="#67E8F9" opacity="0.15" />
        <circle cx="390" cy="300" r="8"  fill="#67E8F9" opacity="0.4" />
        <circle cx="405" cy="490" r="14" fill="#67E8F9" opacity="0.6" />
        <circle cx="405" cy="490" r="28" fill="#67E8F9" opacity="0.12" />

        {/* Charger pins */}
        <circle cx="392" cy="240" r="10" fill="none" stroke="#67E8F9" strokeWidth="2" />
        <circle cx="392" cy="240" r="4"  fill="#67E8F9" />
        <circle cx="396" cy="380" r="10" fill="none" stroke="#FB923C" strokeWidth="2" />
        <circle cx="396" cy="380" r="4"  fill="#FB923C" />

        {/* SOC labels */}
        <rect x="404" y="230" width="36" height="18" rx="4" fill="#0A0F12" opacity="0.8" />
        <text x="422" y="243" fontSize="10" fill="#67E8F9" textAnchor="middle" fontFamily="monospace">68%</text>
        <rect x="408" y="370" width="36" height="18" rx="4" fill="#0A0F12" opacity="0.8" />
        <text x="426" y="383" fontSize="10" fill="#FB923C" textAnchor="middle" fontFamily="monospace">24%</text>

        {/* Cyan dashed route line */}
        <path
          d="M 395 90 Q 393 165 391 245 Q 390 310 395 385 Q 399 440 406 480"
          fill="none"
          stroke="#67E8F9"
          strokeWidth="3"
          strokeDasharray="10 6"
          strokeLinecap="round"
        />
      </svg>

      {/* ROUTE ACTIVE badge */}
      <div className="absolute top-unit-md left-unit-md flex items-center gap-unit-xs bg-surface-container/90 border border-outline-variant rounded-full px-unit-md py-[6px] backdrop-blur-sm">
        <span className="w-2 h-2 rounded-full bg-status-success animate-pulse" aria-hidden="true" />
        <span className="font-mono text-label-mono text-on-surface uppercase tracking-widest">
          ROUTE ACTIVE: HYD → BLR
        </span>
      </div>

      {/* TRIP OPTIMIZED card */}
      <div className="absolute bottom-unit-md left-unit-md max-w-xs bg-surface-container-low/95 border border-outline-variant rounded-xl p-unit-md backdrop-blur-sm">
        <div className="flex items-center gap-unit-sm mb-unit-xs">
          <span className="material-symbols-outlined text-primary text-[18px]" aria-hidden="true">route</span>
          <span className="font-mono text-label-mono text-on-surface uppercase tracking-wider">TRIP OPTIMIZED</span>
        </div>
        <p className="text-body-sm text-on-surface-variant leading-snug">
          Range efficiency is up 4% due to optimal weather. Recommended 15m top-up at
          Kurnool Supercharger for +80km buffer.
        </p>
      </div>
    </div>
  );
}

// ---------------------------------------------------------------------------
// Journey timeline
// ---------------------------------------------------------------------------

function JourneyTimeline() {
  return (
    <div className="flex flex-col gap-unit-sm" aria-label="Journey timeline">
      {JOURNEY_STOPS.map((stop, i) => (
        <div key={stop.id} className="flex gap-unit-sm">
          {/* Dot + line column */}
          <div className="flex flex-col items-center">
            <div className={cn("w-3 h-3 rounded-full mt-1 flex-shrink-0", stop.dot)} />
            {i < JOURNEY_STOPS.length - 1 && (
              <div className="w-[2px] flex-1 bg-outline-variant mt-1 min-h-[24px]" aria-hidden="true" />
            )}
          </div>

          {/* Content */}
          <div
            className={cn(
              "flex-1 pb-unit-md",
              stop.type === "charger"
                ? "bg-surface-container border border-outline-variant rounded-xl p-unit-sm mb-unit-xs"
                : "",
            )}
          >
            <div className="flex items-center justify-between">
              {stop.type === "charger" ? (
                <div className="flex items-center gap-unit-xs">
                  <span className="material-symbols-outlined text-[14px] text-primary" aria-hidden="true">ev_station</span>
                  <span className="font-display font-bold text-body-sm text-primary">{stop.name}</span>
                </div>
              ) : (
                <span className="font-display font-bold text-body-sm text-on-surface">{stop.name}</span>
              )}
              {stop.badge && (
                <span className="font-mono text-[10px] text-on-surface-variant border border-outline-variant rounded px-[6px] py-[2px] tracking-widest">
                  {stop.badge}
                </span>
              )}
            </div>
            <p className="font-mono text-[11px] text-on-surface-variant mt-[2px]">{stop.detail}</p>
            {stop.charge && (
              <p className="font-mono text-[11px] text-primary mt-[2px]">{stop.charge}</p>
            )}
          </div>
        </div>
      ))}
    </div>
  );
}

// ---------------------------------------------------------------------------
// Right panel
// ---------------------------------------------------------------------------

function TripInfoPanel({ onSend }: { onSend: (text: string) => void }) {
  const [input, setInput] = useState("");

  return (
    <div className="flex flex-col gap-unit-md h-full">
      {/* Destination header */}
      <div className="bg-surface-container-low border border-outline-variant rounded-xl p-unit-md">
        <p className="font-mono text-label-mono text-on-surface-variant uppercase tracking-wider">DESTINATION</p>
        <div className="flex items-baseline justify-between mt-unit-xs">
          <h2 className="font-display font-extrabold text-display-md text-on-surface">Bengaluru</h2>
          <div className="text-right">
            <p className="font-display font-bold text-headline-sm text-on-surface">8h 32m</p>
            <p className="font-mono text-[11px] text-on-surface-variant">Arrival 19:45</p>
          </div>
        </div>

        {/* Stats grid 2x2 */}
        <div className="grid grid-cols-2 gap-unit-sm mt-unit-md">
          {[
            { label: "Distance",         value: "575 km",         valueClass: "" },
            { label: "Battery SOC",      value: "92% → 12%",     valueClass: "text-primary" },
            { label: "Est. Consumption", value: "14.2 kWh/100km", valueClass: "" },
            { label: "Stops",            value: "02 Chargers",    valueClass: "" },
          ].map((stat) => (
            <div key={stat.label} className="bg-surface-container border border-outline-variant rounded-lg p-unit-sm">
              <p className="font-mono text-[10px] text-on-surface-variant uppercase tracking-wider">{stat.label}</p>
              <p className={cn("font-display font-bold text-body-lg text-on-surface mt-[2px]", stat.valueClass)}>
                {stat.value}
              </p>
            </div>
          ))}
        </div>
      </div>

      {/* Journey timeline */}
      <div className="bg-surface-container-low border border-outline-variant rounded-xl p-unit-md flex-1 overflow-y-auto">
        <h3 className="font-mono text-label-mono text-on-surface-variant uppercase tracking-widest mb-unit-md">
          JOURNEY TIMELINE
        </h3>
        <JourneyTimeline />
      </div>
    </div>
  );
}

// ---------------------------------------------------------------------------
// Page
// ---------------------------------------------------------------------------

export default function EvTripPage() {
  const {
    sessionId, setSessionId, isStreaming,
  } = useConversationStore();

  const { send } = useTurnStream(sessionId);

  useEffect(() => {
    if (sessionId) return;
    createSession().then((s) => setSessionId(s.id)).catch(() => {});
  }, [sessionId, setSessionId]);

  const handleSend = useCallback(
    (text: string) => {
      if (!sessionId || isStreaming) return;
      send(text);
    },
    [sessionId, isStreaming, send],
  );

  return (
    <div className="min-h-screen bg-background flex flex-col" style={{ paddingBottom: "56px" }}>
      <TopBar />

      <main className="flex-1 flex flex-col lg:flex-row gap-0 overflow-hidden">
        {/* Left 2/3: map */}
        <div className="flex-1 p-unit-md" style={{ minHeight: "500px" }}>
          <RouteMapPlaceholder />
        </div>

        {/* Right 1/3: trip info */}
        <div className="w-full lg:w-[380px] flex-shrink-0 p-unit-md border-t lg:border-t-0 lg:border-l border-outline-variant overflow-y-auto">
          <TripInfoPanel onSend={handleSend} />
        </div>
      </main>

      <BottomUtilityBar />
    </div>
  );
}
