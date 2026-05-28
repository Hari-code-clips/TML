"use client";

/**
 * /test-drive — Lifecycle tab 3: Decision / Test Drive.
 *
 * Agents: Test Drive Coach, Sales (booking).
 *
 * Layout:
 *   - Dealer map area (placeholder map or TestDriveRoute if payload present)
 *   - Slot picker (quick action buttons to request a slot)
 *   - Concierge drawer via ConciergeLayout
 */

import ConciergeLayout from "@/components/concierge/ConciergeLayout";
import TestDriveRoute from "@/components/visual/TestDriveRoute";
import { useConversationStore } from "@/lib/store";

// ---------------------------------------------------------------------------
// Slot picker
// ---------------------------------------------------------------------------

const DEMO_SLOTS = [
  "Tomorrow 10:00 AM",
  "Tomorrow 2:00 PM",
  "Saturday 9:00 AM",
  "Saturday 11:00 AM",
  "Sunday 10:00 AM",
];

const DEMO_DEALERS = [
  "Tata Motors Bengaluru - Indiranagar",
  "Tata Motors Bengaluru - Koramangala",
  "Tata Motors Bengaluru - Whitefield",
];

function SlotPicker() {
  return (
    <section
      className="bg-surface-container-lowest border border-outline-variant rounded-xl p-unit-md space-y-unit-md"
      aria-label="Available test drive slots"
      data-testid="slot-picker"
    >
      <h2 className="font-display font-bold text-headline-sm text-on-background">
        Pick a Slot
      </h2>

      {/* Dealer selector */}
      <div>
        <p className="text-body-sm text-on-surface-variant mb-unit-sm">
          Nearest Dealers
        </p>
        <div className="flex flex-col gap-unit-xs">
          {DEMO_DEALERS.map((dealer) => (
            <div
              key={dealer}
              className="flex items-center gap-unit-sm p-unit-sm border border-outline-variant rounded-lg bg-surface hover:bg-surface-container-low transition-colors cursor-pointer"
              data-testid="dealer-option"
            >
              <span
                className="material-symbols-outlined text-primary text-[18px]"
                aria-hidden="true"
              >
                location_on
              </span>
              <span className="text-body-sm text-on-background">{dealer}</span>
            </div>
          ))}
        </div>
      </div>

      {/* Slot grid */}
      <div>
        <p className="text-body-sm text-on-surface-variant mb-unit-sm">
          Available Slots
        </p>
        <div className="grid grid-cols-2 sm:grid-cols-3 gap-unit-sm">
          {DEMO_SLOTS.map((slot) => (
            <button
              key={slot}
              className="text-body-sm border border-outline-variant rounded-lg px-unit-md py-unit-sm text-on-background hover:border-primary hover:text-primary hover:bg-primary/5 transition-colors"
              data-testid="slot-option"
              aria-label={`Select slot: ${slot}`}
            >
              {slot}
            </button>
          ))}
        </div>
      </div>
    </section>
  );
}

// ---------------------------------------------------------------------------
// Dealer map placeholder
// ---------------------------------------------------------------------------

function DealerMapPlaceholder() {
  return (
    <div
      className="w-full h-64 bg-surface-container-lowest border border-outline-variant rounded-xl flex flex-col items-center justify-center gap-unit-md text-center"
      data-testid="dealer-map"
    >
      <span
        className="material-symbols-outlined text-on-surface-variant text-[48px]"
        aria-hidden="true"
      >
        map
      </span>
      <div>
        <p className="font-mono text-label-mono text-on-surface-variant uppercase tracking-wider">
          Tata Dealer Network
        </p>
        <p className="text-body-sm text-on-surface-variant mt-1">
          Ask for nearest dealers to see them on the map
        </p>
      </div>
    </div>
  );
}

// ---------------------------------------------------------------------------
// Page content
// ---------------------------------------------------------------------------

function TestDriveContent() {
  const { visualPayload } = useConversationStore();

  const hasRoute =
    visualPayload?.type === "test_drive_route" ||
    visualPayload?.type === "service_slots";

  return (
    <div className="px-unit-lg py-unit-lg space-y-unit-lg max-w-container mx-auto">
      {/* Heading */}
      <section>
        <h1
          className="font-display font-extrabold text-display-md text-on-background"
          data-testid="test-drive-heading"
        >
          Book a Test Drive
        </h1>
        <p className="text-body-lg text-on-surface-variant mt-unit-sm">
          Get behind the wheel at your nearest Tata dealer.
        </p>
      </section>

      {/* Map + route */}
      <section aria-label="Map and route" data-testid="test-drive-map-section">
        {hasRoute && visualPayload ? (
          <TestDriveRoute data={visualPayload.data} />
        ) : (
          <DealerMapPlaceholder />
        )}
      </section>

      {/* Slot picker */}
      <SlotPicker />

      {/* Test drive coach tips */}
      <section
        className="bg-primary/5 border border-primary/20 rounded-xl p-unit-md"
        aria-label="Test drive tips"
        data-testid="test-drive-tips"
      >
        <h2 className="font-display font-bold text-headline-sm text-primary mb-unit-sm">
          What to test on your drive
        </h2>
        <ul className="space-y-unit-xs text-body-sm text-on-surface">
          <li className="flex items-start gap-unit-sm">
            <span className="material-symbols-outlined text-primary text-[16px] mt-0.5" aria-hidden="true">
              speed
            </span>
            Highway acceleration and overtaking confidence
          </li>
          <li className="flex items-start gap-unit-sm">
            <span className="material-symbols-outlined text-primary text-[16px] mt-0.5" aria-hidden="true">
              traffic
            </span>
            City bumper-to-bumper visibility and parking
          </li>
          <li className="flex items-start gap-unit-sm">
            <span className="material-symbols-outlined text-primary text-[16px] mt-0.5" aria-hidden="true">
              settings_suggest
            </span>
            Infotainment, voice controls, and driver assists
          </li>
          <li className="flex items-start gap-unit-sm">
            <span className="material-symbols-outlined text-primary text-[16px] mt-0.5" aria-hidden="true">
              family_restroom
            </span>
            Rear-seat comfort for your family
          </li>
        </ul>
      </section>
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
