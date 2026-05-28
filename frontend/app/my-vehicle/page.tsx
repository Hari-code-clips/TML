"use client";

/**
 * /my-vehicle — Lifecycle tab 4: Onboarding, Daily use, Lifecycle, Loyalty.
 *
 * Agents: Documents, EV Advisor (trip), First Drive, App Pairing, Home Charger,
 * Warranty Watch, Upgrade Concierge, Carbon Coach, Family Lifecycle, Loyalty Tier,
 * Referral Concierge.
 *
 * For anonymous prospects: gate with "Sign in" CTA.
 * For owners: show vehicle summary + sub-tabbed content.
 */

import { useState } from "react";
import ConciergeLayout from "@/components/concierge/ConciergeLayout";
import DocumentGallery from "@/components/visual/DocumentGallery";
import TripMap from "@/components/visual/TripMap";
import LoyaltyCard from "@/components/visual/LoyaltyCard";
import WarrantyStatus from "@/components/visual/WarrantyStatus";
import CarbonCoach from "@/components/visual/CarbonCoach";
import LifecycleMilestone from "@/components/visual/LifecycleMilestone";
import { useConversationStore } from "@/lib/store";

// ---------------------------------------------------------------------------
// Sub-tab definitions
// ---------------------------------------------------------------------------

type SubTab = "overview" | "documents" | "trips" | "loyalty" | "lifecycle";

const SUB_TABS: { key: SubTab; label: string }[] = [
  { key: "overview", label: "Overview" },
  { key: "documents", label: "Documents" },
  { key: "trips", label: "Trips" },
  { key: "loyalty", label: "Loyalty" },
  { key: "lifecycle", label: "Lifecycle" },
];

// ---------------------------------------------------------------------------
// Sign-in gate (anonymous prospect)
// ---------------------------------------------------------------------------

function SignInGate() {
  return (
    <div
      className="flex flex-col items-center justify-center min-h-[480px] text-center gap-unit-lg px-unit-lg"
      data-testid="my-vehicle-gate"
    >
      <span
        className="material-symbols-outlined text-on-surface-variant text-[64px]"
        aria-hidden="true"
      >
        lock
      </span>
      <div>
        <h2 className="font-display font-bold text-headline-lg text-on-background">
          Sign in to see your vehicle
        </h2>
        <p className="text-body-lg text-on-surface-variant mt-unit-sm max-w-md mx-auto">
          Your vehicle history, documents, trips, and loyalty rewards are waiting.
        </p>
      </div>
      <a
        href="/explore"
        className="inline-flex items-center gap-unit-sm bg-primary text-on-primary font-medium px-unit-xl py-unit-md rounded-full hover:bg-primary/90 transition-colors"
        data-testid="sign-in-cta"
      >
        <span
          className="material-symbols-outlined text-[18px]"
          aria-hidden="true"
        >
          arrow_back
        </span>
        Back to Explore
      </a>
    </div>
  );
}

// ---------------------------------------------------------------------------
// Vehicle summary header (owner mode)
// ---------------------------------------------------------------------------

function VehicleSummary() {
  // In production this would come from a real owner profile API.
  // For now we show a plausible example.
  return (
    <section
      className="bg-surface-container-lowest border border-outline-variant rounded-xl p-unit-md flex flex-col sm:flex-row gap-unit-md items-start"
      aria-label="Vehicle summary"
      data-testid="vehicle-summary"
    >
      <div
        className="w-20 h-20 rounded-xl bg-surface-container-high flex items-center justify-center flex-shrink-0"
        aria-hidden="true"
      >
        <span className="material-symbols-outlined text-on-surface-variant text-[36px]">
          directions_car
        </span>
      </div>
      <div className="flex-1 space-y-unit-xs">
        <h2 className="font-display font-bold text-headline-sm text-on-background">
          Nexon.ev MAX
        </h2>
        <p className="text-body-sm text-on-surface-variant font-mono">
          VIN: MALT421BS00000001
        </p>
        <div className="flex flex-wrap gap-unit-sm text-label-mono text-on-surface-variant">
          <span>Purchased: Jan 2024</span>
          <span className="text-outline-variant">·</span>
          <span>52,800 km</span>
          <span className="text-outline-variant">·</span>
          <span>Pristine White</span>
        </div>
      </div>
      <div className="flex flex-col gap-unit-xs items-end">
        <span className="text-label-mono text-on-surface-variant">Next service</span>
        <span className="font-mono text-body-sm text-primary font-medium">
          in 1,200 km
        </span>
      </div>
    </section>
  );
}

// ---------------------------------------------------------------------------
// Sub-tab content panels
// ---------------------------------------------------------------------------

function OverviewPanel() {
  return (
    <div className="grid grid-cols-1 sm:grid-cols-2 gap-unit-md" data-testid="overview-panel">
      <div className="bg-surface-container-lowest border border-outline-variant rounded-xl p-unit-md">
        <h3 className="font-display font-bold text-body-lg text-on-background mb-unit-sm">
          Vehicle Health
        </h3>
        <div className="space-y-unit-sm">
          {[
            { label: "Battery", value: "92%", status: "good" },
            { label: "Tyres", value: "Good", status: "good" },
            { label: "Brakes", value: "OK", status: "ok" },
            { label: "Service Due", value: "1,200 km", status: "warn" },
          ].map((item) => (
            <div key={item.label} className="flex justify-between items-center">
              <span className="text-body-sm text-on-surface-variant">{item.label}</span>
              <span
                className={`text-body-sm font-medium ${
                  item.status === "good"
                    ? "text-emerald-600"
                    : item.status === "warn"
                    ? "text-amber-600"
                    : "text-on-surface"
                }`}
              >
                {item.value}
              </span>
            </div>
          ))}
        </div>
      </div>

      <div className="bg-surface-container-lowest border border-outline-variant rounded-xl p-unit-md">
        <h3 className="font-display font-bold text-body-lg text-on-background mb-unit-sm">
          Quick Actions
        </h3>
        <div className="space-y-unit-xs">
          {[
            "Book next service",
            "Check warranty status",
            "Download documents",
            "Plan an EV trip",
          ].map((action) => (
            <button
              key={action}
              className="w-full text-left text-body-sm text-primary border border-primary/20 rounded-lg px-unit-md py-unit-sm hover:bg-primary/5 transition-colors"
              data-testid="quick-action"
            >
              {action}
            </button>
          ))}
        </div>
      </div>
    </div>
  );
}

function DocumentsPanel({ payload }: { payload: Record<string, unknown> | null }) {
  if (!payload) {
    return (
      <div
        className="bg-surface-container-lowest border border-outline-variant border-dashed rounded-xl p-unit-xl flex flex-col items-center justify-center text-center gap-unit-md min-h-[200px]"
        data-testid="documents-empty"
      >
        <span className="material-symbols-outlined text-on-surface-variant text-[40px]" aria-hidden="true">
          folder_open
        </span>
        <p className="text-body-sm text-on-surface-variant">
          Ask about your RC, insurance policy, warranty, or owner&apos;s manual.
        </p>
      </div>
    );
  }
  return <DocumentGallery data={payload} />;
}

function TripsPanel({ payload }: { payload: Record<string, unknown> | null }) {
  if (!payload) {
    return (
      <div
        className="bg-surface-container-lowest border border-outline-variant border-dashed rounded-xl p-unit-xl flex flex-col items-center justify-center text-center gap-unit-md min-h-[240px]"
        data-testid="trips-empty"
      >
        <span className="material-symbols-outlined text-on-surface-variant text-[40px]" aria-hidden="true">
          map
        </span>
        <p className="text-body-sm text-on-surface-variant">
          Plan a trip from Bengaluru to Mysore with EV charging stops — ask the concierge.
        </p>
      </div>
    );
  }
  return <TripMap data={payload} />;
}

function LoyaltyPanel({ payload }: { payload: Record<string, unknown> | null }) {
  if (!payload) {
    return (
      <div
        className="bg-surface-container-lowest border border-outline-variant border-dashed rounded-xl p-unit-xl flex flex-col items-center justify-center text-center gap-unit-md min-h-[200px]"
        data-testid="loyalty-empty"
      >
        <span className="material-symbols-outlined text-on-surface-variant text-[40px]" aria-hidden="true">
          stars
        </span>
        <p className="text-body-sm text-on-surface-variant">
          Ask about your loyalty tier, Tata Neu points, or referral rewards.
        </p>
      </div>
    );
  }
  return (
    <div className="space-y-unit-md">
      <LoyaltyCard data={payload} />
      <CarbonCoach data={payload} />
    </div>
  );
}

function LifecyclePanel({ payload }: { payload: Record<string, unknown> | null }) {
  if (!payload) {
    return (
      <div
        className="bg-surface-container-lowest border border-outline-variant border-dashed rounded-xl p-unit-xl flex flex-col items-center justify-center text-center gap-unit-md min-h-[200px]"
        data-testid="lifecycle-empty"
      >
        <span className="material-symbols-outlined text-on-surface-variant text-[40px]" aria-hidden="true">
          history
        </span>
        <p className="text-body-sm text-on-surface-variant">
          Ask about your warranty expiry, upgrade options, or upcoming milestones.
        </p>
      </div>
    );
  }
  return (
    <div className="space-y-unit-md">
      <WarrantyStatus data={payload} />
      <LifecycleMilestone data={payload} />
    </div>
  );
}

// ---------------------------------------------------------------------------
// Page content (inside layout, owner mode)
// ---------------------------------------------------------------------------

function MyVehicleContent({ isOwner }: { isOwner: boolean }) {
  const [subTab, setSubTab] = useState<SubTab>("overview");
  const { visualPayload } = useConversationStore();

  if (!isOwner) {
    return <SignInGate />;
  }

  const payloadData =
    visualPayload?.data as Record<string, unknown> | null ?? null;

  return (
    <div className="px-unit-lg py-unit-lg space-y-unit-lg max-w-container mx-auto">
      {/* Vehicle summary */}
      <VehicleSummary />

      {/* Sub-tab navigation */}
      <nav
        className="flex gap-unit-xs overflow-x-auto scrollbar-none border-b border-outline-variant pb-0"
        aria-label="My vehicle sections"
        data-testid="my-vehicle-sub-tabs"
      >
        {SUB_TABS.map((tab) => (
          <button
            key={tab.key}
            onClick={() => setSubTab(tab.key)}
            aria-current={subTab === tab.key ? "true" : undefined}
            data-testid={`sub-tab-${tab.key}`}
            className={`text-body-sm px-unit-md py-unit-sm -mb-px border-b-2 whitespace-nowrap transition-colors ${
              subTab === tab.key
                ? "border-primary text-primary font-medium"
                : "border-transparent text-on-surface-variant hover:text-on-surface"
            }`}
          >
            {tab.label}
          </button>
        ))}
      </nav>

      {/* Sub-tab content */}
      <div data-testid="my-vehicle-content">
        {subTab === "overview" && <OverviewPanel />}
        {subTab === "documents" && <DocumentsPanel payload={payloadData} />}
        {subTab === "trips" && <TripsPanel payload={payloadData} />}
        {subTab === "loyalty" && <LoyaltyPanel payload={payloadData} />}
        {subTab === "lifecycle" && <LifecyclePanel payload={payloadData} />}
      </div>
    </div>
  );
}

// ---------------------------------------------------------------------------
// Page export
// ---------------------------------------------------------------------------

export default function MyVehiclePage() {
  // In production, derive isOwner from auth context / customer profile.
  // For demo purposes, we check localStorage.
  const isOwner =
    typeof window !== "undefined"
      ? localStorage.getItem("tata-owner") === "true"
      : false;

  return (
    <ConciergeLayout
      currentTab="my-vehicle"
      currentStage="owner"
      isOwner={isOwner}
    >
      <MyVehicleContent isOwner={isOwner} />
    </ConciergeLayout>
  );
}
