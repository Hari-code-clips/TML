"use client";

/**
 * /test-drive — Book a test drive.
 * Two-column: left map + pins, right slot picker + coach card.
 * Dark command-center aesthetic.
 */

import { useState } from "react";
import ConciergeLayout from "@/components/concierge/ConciergeLayout";
import TestDriveRoute from "@/components/visual/TestDriveRoute";
import { useConversationStore } from "@/lib/store";
import { cn } from "@/lib/cn";

// ---------------------------------------------------------------------------
// Demo data
// ---------------------------------------------------------------------------

const DEALERS = [
  { id: "indiranagar", name: "Tata Motors — Indiranagar", address: "HAL 2nd Stage, Bengaluru", distance: "2.4 km", rating: 4.8 },
  { id: "koramangala", name: "Tata Motors — Koramangala", address: "5th Block, Bengaluru",       distance: "4.1 km", rating: 4.7 },
  { id: "whitefield",  name: "Tata Motors — Whitefield",  address: "ITPL Main Rd, Bengaluru",    distance: "7.8 km", rating: 4.6 },
];

// Next 5 days of slots
const SLOTS: { date: string; slots: string[] }[] = [
  { date: "Tomorrow",  slots: ["10:00 AM", "2:00 PM", "4:00 PM"] },
  { date: "Sat 01 Jun", slots: ["9:00 AM", "11:00 AM", "3:00 PM"] },
  { date: "Sun 02 Jun", slots: ["10:00 AM", "1:00 PM"] },
];

// ---------------------------------------------------------------------------
// Dark map placeholder with dealer pins
// ---------------------------------------------------------------------------

function DealerMapPlaceholder() {
  return (
    <div
      className="relative w-full rounded-xl overflow-hidden"
      style={{ minHeight: "360px", background: "radial-gradient(ellipse at center, #0E2030 0%, #0A0F12 80%)" }}
      aria-label="Tata dealer network map"
      data-testid="dealer-map"
    >
      <svg className="absolute inset-0 w-full h-full opacity-30" viewBox="0 0 700 400" preserveAspectRatio="xMidYMid slice" aria-hidden="true">
        {/* Grid */}
        {[60, 120, 180, 240, 300, 360].map((y) => (
          <line key={`h${y}`} x1="0" y1={y} x2="700" y2={y} stroke="#3A4A53" strokeWidth="0.8" />
        ))}
        {[100, 200, 300, 400, 500, 600].map((x) => (
          <line key={`v${x}`} x1={x} y1="0" x2={x} y2="400" stroke="#3A4A53" strokeWidth="0.8" />
        ))}
        {/* Roads */}
        <path d="M 0 200 Q 200 190 350 200 Q 500 210 700 195" fill="none" stroke="#3A4A53" strokeWidth="3" />
        <path d="M 350 0 Q 345 100 350 200 Q 355 300 350 400" fill="none" stroke="#3A4A53" strokeWidth="3" />
        <path d="M 100 50 Q 250 120 350 200 Q 500 290 650 350" fill="none" stroke="#3A4A53" strokeWidth="1.5" />
        {/* Route loop */}
        <path d="M 200 200 Q 280 150 350 200 Q 420 250 350 300 Q 280 350 200 300 Q 130 250 200 200" fill="none" stroke="#67E8F9" strokeWidth="2" strokeDasharray="8 4" />
        {/* Dealer pins */}
        <circle cx="260" cy="185" r="10" fill="none" stroke="#67E8F9" strokeWidth="2" />
        <circle cx="260" cy="185" r="4"  fill="#67E8F9" />
        <circle cx="380" cy="230" r="10" fill="none" stroke="#67E8F9" strokeWidth="2" />
        <circle cx="380" cy="230" r="4"  fill="#67E8F9" />
        <circle cx="450" cy="175" r="10" fill="none" stroke="#67E8F9" strokeWidth="2" />
        <circle cx="450" cy="175" r="4"  fill="#67E8F9" />
      </svg>

      {/* Overlay badge */}
      <div className="absolute top-unit-md left-unit-md flex items-center gap-unit-xs bg-surface-container/90 border border-outline-variant rounded-full px-unit-md py-[6px]">
        <span className="material-symbols-outlined text-primary text-[14px]" aria-hidden="true">location_on</span>
        <span className="font-mono text-label-mono text-on-surface uppercase tracking-widest">TATA DEALER NETWORK</span>
      </div>
    </div>
  );
}

// ---------------------------------------------------------------------------
// Slot picker
// ---------------------------------------------------------------------------

function SlotPicker({ selectedDealer }: { selectedDealer: string }) {
  const [selectedSlot, setSelectedSlot] = useState<string | null>(null);

  return (
    <div className="bg-surface-container-low border border-outline-variant rounded-xl p-unit-md flex flex-col gap-unit-md" data-testid="slot-picker">
      <h2 className="font-display font-bold text-headline-sm text-on-surface">Pick a Slot</h2>
      <p className="font-mono text-[11px] text-on-surface-variant">
        {selectedDealer || "Select a dealer above"}
      </p>

      {SLOTS.map((day) => (
        <div key={day.date}>
          <p className="font-mono text-label-mono text-on-surface-variant uppercase tracking-wider mb-unit-sm">{day.date}</p>
          <div className="flex flex-wrap gap-unit-xs">
            {day.slots.map((slot) => {
              const key = `${day.date}-${slot}`;
              const isSelected = selectedSlot === key;
              return (
                <button
                  key={key}
                  onClick={() => setSelectedSlot(key)}
                  aria-label={`Book ${day.date} at ${slot}`}
                  data-testid="slot-option"
                  className={cn(
                    "font-mono text-label-mono tracking-wider px-unit-md py-unit-sm rounded border transition-colors",
                    isSelected
                      ? "bg-primary text-on-primary border-primary"
                      : "border-outline-variant text-on-surface-variant hover:border-primary/50 hover:text-on-surface",
                  )}
                >
                  {slot}
                </button>
              );
            })}
          </div>
        </div>
      ))}

      {selectedSlot && (
        <button className="w-full py-unit-sm bg-primary text-on-primary rounded font-mono text-label-mono tracking-widest hover:shadow-glow transition-all mt-unit-sm">
          CONFIRM TEST DRIVE
        </button>
      )}
    </div>
  );
}

// ---------------------------------------------------------------------------
// Test drive coach card
// ---------------------------------------------------------------------------

const COACH_TIPS = [
  { icon: "speed",          text: "Highway acceleration and overtaking confidence" },
  { icon: "traffic",        text: "City bumper-to-bumper visibility and parking" },
  { icon: "settings_suggest", text: "Infotainment, voice controls, and driver assists" },
  { icon: "family_restroom", text: "Rear-seat comfort for your family" },
];

function TestDriveCoach() {
  return (
    <div
      className="bg-primary/5 border border-primary/20 rounded-xl p-unit-md"
      aria-label="Test drive tips"
      data-testid="test-drive-tips"
    >
      <h2 className="font-display font-bold text-headline-sm text-primary mb-unit-md">
        What to test on your drive
      </h2>
      <ul className="flex flex-col gap-unit-sm">
        {COACH_TIPS.map((tip) => (
          <li key={tip.icon} className="flex items-start gap-unit-sm">
            <span className="material-symbols-outlined text-primary text-[16px] mt-[2px] flex-shrink-0" aria-hidden="true">
              {tip.icon}
            </span>
            <span className="text-body-sm text-on-surface">{tip.text}</span>
          </li>
        ))}
      </ul>
    </div>
  );
}

// ---------------------------------------------------------------------------
// Page content
// ---------------------------------------------------------------------------

function TestDriveContent() {
  const [selectedDealer, setSelectedDealer] = useState(DEALERS[0].id);
  const { visualPayload } = useConversationStore();

  const hasRoute =
    visualPayload?.type === "test_drive_route" ||
    visualPayload?.type === "service_slots";

  const selectedDealerObj = DEALERS.find((d) => d.id === selectedDealer);

  return (
    <div className="px-unit-lg py-unit-lg max-w-container mx-auto">
      <section className="mb-unit-lg">
        <h1
          className="font-display font-extrabold text-on-surface"
          style={{ fontSize: "clamp(28px, 4vw, 48px)", lineHeight: 1.1 }}
          data-testid="test-drive-heading"
        >
          Book a Test Drive
        </h1>
        <p className="text-body-lg text-on-surface-variant mt-unit-sm">
          Get behind the wheel at your nearest Tata dealer.
        </p>
      </section>

      <div className="flex flex-col lg:flex-row gap-unit-lg">
        {/* Left: Map */}
        <div className="flex-1 flex flex-col gap-unit-md">
          <section aria-label="Dealer map" data-testid="test-drive-map-section">
            {hasRoute && visualPayload ? (
              <TestDriveRoute data={visualPayload.data} />
            ) : (
              <DealerMapPlaceholder />
            )}
          </section>

          {/* Dealer selector */}
          <div className="flex flex-col gap-unit-xs">
            {DEALERS.map((dealer) => (
              <button
                key={dealer.id}
                onClick={() => setSelectedDealer(dealer.id)}
                data-testid="dealer-option"
                className={cn(
                  "flex items-center gap-unit-md p-unit-md border rounded-xl text-left transition-colors",
                  selectedDealer === dealer.id
                    ? "border-primary bg-primary/5"
                    : "border-outline-variant bg-surface-container-low hover:border-outline",
                )}
              >
                <span className="material-symbols-outlined text-primary text-[22px] flex-shrink-0" aria-hidden="true">location_on</span>
                <div className="flex-1">
                  <p className="font-display font-bold text-body-sm text-on-surface">{dealer.name}</p>
                  <p className="font-mono text-[11px] text-on-surface-variant mt-[2px]">
                    {dealer.address} · {dealer.distance} · {dealer.rating}&#9733;
                  </p>
                </div>
                {selectedDealer === dealer.id && (
                  <span className="material-symbols-outlined text-primary text-[18px]" aria-hidden="true">check_circle</span>
                )}
              </button>
            ))}
          </div>
        </div>

        {/* Right: Slot picker + coach */}
        <div className="w-full lg:w-[380px] flex-shrink-0 flex flex-col gap-unit-md">
          <SlotPicker selectedDealer={selectedDealerObj?.name ?? ""} />
          <TestDriveCoach />
        </div>
      </div>
    </div>
  );
}

// ---------------------------------------------------------------------------
// Page export
// ---------------------------------------------------------------------------

export default function TestDrivePage() {
  return (
    <ConciergeLayout currentTab="test-drive" currentStage="decision">
      <TestDriveContent />
    </ConciergeLayout>
  );
}
