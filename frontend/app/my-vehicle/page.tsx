"use client";

/**
 * /my-vehicle — Ownership Profile + Document Repository.
 * Matches screenshot 11.19.23.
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
import { usePlus } from "@/lib/usePlus";
import { cn } from "@/lib/cn";

// ---------------------------------------------------------------------------
// Document cards data
// ---------------------------------------------------------------------------

type DocStatus = "REGISTRATION" | "RENEWAL DUE" | "ACTIVE" | "TECHNICAL" | "CHRONOLOGY";

interface DocCard {
  id: string;
  status: DocStatus;
  title: string;
  description: string;
}

const DOC_CARDS: DocCard[] = [
  {
    id: "rc",
    status: "REGISTRATION",
    title: "RC Book",
    description: "Valid until Dec 2036. Electronic certificate...",
  },
  {
    id: "insurance",
    status: "RENEWAL DUE",
    title: "Insurance",
    description: "Comprehensive policy coverage by Tata AIG....",
  },
  {
    id: "warranty",
    status: "ACTIVE",
    title: "Warranty",
    description: "Extended 5-year coverage. Valid for...",
  },
  {
    id: "manual",
    status: "TECHNICAL",
    title: "Manual",
    description: "Digital owners guide and interactive...",
  },
  {
    id: "history",
    status: "CHRONOLOGY",
    title: "History",
    description: "Full service chronology and verified...",
  },
];

const STATUS_STYLES: Record<DocStatus, { pill: string; border: string }> = {
  "REGISTRATION": { pill: "bg-primary/20 text-primary border-primary/40",   border: "" },
  "RENEWAL DUE":  { pill: "bg-alert/20 text-alert border-alert/40",         border: "border-t-2 border-t-alert" },
  "ACTIVE":       { pill: "bg-status-success/20 text-status-success border-status-success/40", border: "" },
  "TECHNICAL":    { pill: "bg-outline/20 text-on-surface-variant border-outline/40", border: "" },
  "CHRONOLOGY":   { pill: "bg-outline/20 text-on-surface-variant border-outline/40", border: "" },
};

// ---------------------------------------------------------------------------
// Document card
// ---------------------------------------------------------------------------

function DocCardTile({ card }: { card: DocCard }) {
  const styles = STATUS_STYLES[card.status];
  return (
    <div
      className={cn(
        "bg-surface-container-low border border-outline-variant rounded-xl overflow-hidden flex flex-col",
        styles.border,
      )}
      data-testid={`doc-card-${card.id}`}
    >
      {/* Dark image area */}
      <div
        className="h-32 bg-surface-container-high relative flex items-end p-unit-sm"
        aria-hidden="true"
        style={{
          background: "linear-gradient(135deg, #0E1419 0%, #1A232A 100%)",
        }}
      >
        {/* Status badge */}
        <span
          className={cn(
            "font-mono text-[10px] tracking-widest uppercase px-2 py-[3px] rounded border",
            styles.pill,
          )}
        >
          {card.status}
        </span>
      </div>

      {/* Content */}
      <div className="flex flex-col gap-unit-xs p-unit-md flex-1">
        <h3 className="font-display font-bold text-body-lg text-on-surface">{card.title}</h3>
        <p className="text-body-sm text-on-surface-variant flex-1 leading-snug">{card.description}</p>
      </div>

      {/* Actions */}
      <div className="flex items-center gap-unit-xs px-unit-md pb-unit-md">
        <button className="flex-1 py-unit-sm border border-outline-variant rounded text-body-sm text-on-surface hover:border-primary hover:text-primary transition-colors font-mono tracking-wider">
          VIEW
        </button>
        <button
          aria-label={`Download ${card.title}`}
          className="w-9 h-9 flex items-center justify-center border border-outline-variant rounded text-on-surface-variant hover:border-primary hover:text-primary transition-colors"
        >
          <span className="material-symbols-outlined text-[18px]" aria-hidden="true">download</span>
        </button>
      </div>
    </div>
  );
}

// ---------------------------------------------------------------------------
// Concierge reminder notification
// ---------------------------------------------------------------------------

function ConciergeReminder({ onDismiss, onAssist }: { onDismiss: () => void; onAssist: () => void }) {
  return (
    <div
      className="bg-surface-container-low border-l-4 border-primary border border-outline-variant rounded-xl p-unit-md flex items-start gap-unit-md"
      role="alert"
      aria-label="Concierge reminder"
      data-testid="concierge-reminder"
    >
      <div className="w-10 h-10 rounded-full bg-primary-container flex items-center justify-center flex-shrink-0">
        <span className="material-symbols-outlined text-primary text-[20px]" aria-hidden="true">headphones</span>
      </div>
      <div className="flex-1">
        <p className="font-mono text-label-mono text-primary uppercase tracking-widest">Concierge Reminder</p>
        <p className="text-body-sm text-on-surface mt-unit-xs">
          Your Insurance policy renewal is pending. Would you like our team to
          assist with the paperwork today?
        </p>
        <div className="flex gap-unit-sm mt-unit-md">
          <button
            onClick={onDismiss}
            className="px-unit-md py-unit-sm text-body-sm text-on-surface-variant border border-outline-variant rounded hover:text-on-surface transition-colors"
          >
            DISMISS
          </button>
          <button
            onClick={onAssist}
            className="px-unit-md py-unit-sm text-body-sm bg-primary text-on-primary rounded hover:shadow-glow transition-all font-medium"
          >
            ASSIST ME
          </button>
        </div>
      </div>
    </div>
  );
}

// ---------------------------------------------------------------------------
// Ownership Profile hero band
// ---------------------------------------------------------------------------

const PLUS_TIER_STYLES: Record<string, { color: string; border: string }> = {
  silver: { color: "text-[#C0C0C0]",  border: "border-[#C0C0C0]/50" },
  gold:   { color: "text-[#F0B100]",  border: "border-[#F0B100]/50" },
  platinum: { color: "text-primary", border: "border-primary/50" },
};

function OwnershipProfile() {
  const { tier: plusTier, isPlus, startedAt } = usePlus();
  const plusStyle = plusTier ? PLUS_TIER_STYLES[plusTier] : null;

  const memberSinceYear = startedAt
    ? new Date(startedAt).toLocaleDateString("en-IN", { month: "short", year: "numeric" }).toUpperCase()
    : null;

  return (
    <div
      className="bg-surface-container-low border-l-4 border-primary border border-outline-variant rounded-xl px-unit-lg py-unit-md flex flex-col sm:flex-row sm:items-center justify-between gap-unit-md"
      data-testid="ownership-profile"
    >
      <div className="flex flex-col gap-unit-xs">
        <span className="font-mono text-label-mono text-primary uppercase tracking-widest">OWNERSHIP PROFILE</span>
        <h1 className="font-display font-extrabold text-display-md text-on-surface">Aditya Vardhan</h1>
        <div className="flex items-center gap-unit-md flex-wrap mt-unit-xs">
          <span className="flex items-center gap-unit-xs border border-outline-variant rounded-full px-unit-sm py-[3px] text-body-sm text-on-surface-variant">
            <span className="material-symbols-outlined text-[14px] text-on-surface-variant" aria-hidden="true">settings</span>
            Premium Entity
          </span>
          <span className="font-mono text-label-mono text-on-surface-variant">
            VIN: MAT92000X8J10442
          </span>
          {/* Concierge Plus membership line */}
          {isPlus && plusTier && plusStyle && (
            <span
              className={`flex items-center gap-1 border rounded-full px-unit-sm py-[3px] font-mono text-[10px] uppercase tracking-widest ${plusStyle.color} ${plusStyle.border}`}
              data-testid="my-vehicle-plus-badge"
            >
              <span className="material-symbols-outlined text-[12px]" aria-hidden="true">workspace_premium</span>
              MEMBERSHIP — PLUS {plusTier.toUpperCase()}
              {memberSinceYear && (
                <span className="text-on-surface-variant/70 normal-case tracking-normal ml-1">
                  since {memberSinceYear}
                </span>
              )}
            </span>
          )}
        </div>
      </div>

      <div className="flex gap-unit-lg sm:text-right">
        <div>
          <p className="font-mono text-label-mono text-on-surface-variant uppercase tracking-wider">Member Since</p>
          <p className="font-display font-bold text-headline-sm text-on-surface mt-[2px]">AUG 2021</p>
        </div>
        <div className="border-l border-outline-variant pl-unit-lg">
          <p className="font-mono text-label-mono text-on-surface-variant uppercase tracking-wider">Tier</p>
          <p className="font-mono text-label-mono text-status-success font-bold mt-[2px] tracking-widest">GOLD FLEET</p>
        </div>
      </div>
    </div>
  );
}

// ---------------------------------------------------------------------------
// Main page content (always owner mode per design)
// ---------------------------------------------------------------------------

function MyVehicleContent() {
  const [showReminder, setShowReminder] = useState(true);
  const { visualPayload } = useConversationStore();

  const payloadData = visualPayload?.data as Record<string, unknown> | null ?? null;
  const hasGallery = visualPayload?.type === "document_gallery";
  const hasTrip = Boolean(payloadData?.trip_plan || payloadData?.origin);
  const hasLoyalty = visualPayload?.type === "loyalty_card";
  const hasWarranty = visualPayload?.type === "warranty_status";

  return (
    <div className="px-unit-lg py-unit-lg space-y-unit-lg max-w-container mx-auto">
      {/* Ownership profile */}
      <OwnershipProfile />

      {/* Document Repository */}
      <section aria-labelledby="doc-repo-heading">
        <div className="flex items-center justify-between mb-unit-md">
          <div className="flex items-center gap-unit-sm">
            <span className="material-symbols-outlined text-primary text-[22px]" aria-hidden="true">folder_open</span>
            <h2 id="doc-repo-heading" className="font-display font-bold text-headline-sm text-on-surface">
              Document Repository
            </h2>
          </div>
          <span className="font-mono text-label-mono text-on-surface-variant uppercase tracking-wider">
            5 SECURE ASSETS
          </span>
        </div>

        {hasGallery && payloadData ? (
          <DocumentGallery data={payloadData} />
        ) : (
          <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-unit-md" data-testid="doc-cards-grid">
            {DOC_CARDS.map((card) => (
              <DocCardTile key={card.id} card={card} />
            ))}
          </div>
        )}
      </section>

      {/* Dynamic payload sections */}
      {hasTrip && payloadData && (
        <section aria-label="Trip map">
          <TripMap data={payloadData} />
        </section>
      )}
      {hasLoyalty && payloadData && (
        <section aria-label="Loyalty" className="space-y-unit-md">
          <LoyaltyCard data={payloadData} />
          <CarbonCoach data={payloadData} />
        </section>
      )}
      {hasWarranty && payloadData && (
        <section aria-label="Warranty and lifecycle" className="space-y-unit-md">
          <WarrantyStatus data={payloadData} />
          <LifecycleMilestone data={payloadData} />
        </section>
      )}

      {/* Concierge reminder */}
      {showReminder && (
        <ConciergeReminder
          onDismiss={() => setShowReminder(false)}
          onAssist={() => {
            setShowReminder(false);
            window.dispatchEvent(new CustomEvent("tata:open-concierge"));
          }}
        />
      )}
    </div>
  );
}

// ---------------------------------------------------------------------------
// Page export
// ---------------------------------------------------------------------------

export default function MyVehiclePage() {
  return (
    <ConciergeLayout currentTab="my-vehicle" currentStage="owner" isOwner>
      <MyVehicleContent />
    </ConciergeLayout>
  );
}
