"use client";

/**
 * /service — Lifecycle tab 5: Service, Crisis.
 *
 * Agents: Service, Service Predictive, Recall Watch, Loaner Coordinator,
 * Accident Helper, Roadside.
 *
 * Layout:
 *   - Service status (if active)
 *   - Service stepper
 *   - Emergency strip (Roadside CTA)
 *   - Recall notice (if applicable)
 *   - Accident reporting button
 *   - Loaner status (if applicable)
 *   - Concierge drawer via ConciergeLayout
 */

import ConciergeLayout from "@/components/concierge/ConciergeLayout";
import ServiceStatus from "@/components/visual/ServiceStatus";
import ServiceStepper from "@/components/visual/ServiceStepper";
import RecallNotice from "@/components/visual/RecallNotice";
import LoanerCard from "@/components/visual/LoanerCard";
import AccidentFnol from "@/components/visual/AccidentFnol";
import EstimatedBillCard from "@/components/visual/EstimatedBillCard";
import { useConversationStore } from "@/lib/store";
import { useState } from "react";

// ---------------------------------------------------------------------------
// Roadside emergency strip
// ---------------------------------------------------------------------------

function RoadsideEmergencyStrip() {
  return (
    <section
      className="bg-tertiary/5 border border-tertiary/30 rounded-xl p-unit-md flex flex-col sm:flex-row items-center gap-unit-md"
      role="alert"
      aria-label="Roadside emergency"
      data-testid="roadside-strip"
    >
      <div className="flex-1">
        <h2 className="font-display font-bold text-headline-sm text-tertiary">
          Roadside Emergency?
        </h2>
        <p className="text-body-sm text-on-surface-variant mt-1">
          Flat tyre, breakdown, accident, lockout — we dispatch help immediately.
          24x7 via Tata RSA.
        </p>
      </div>
      <a
        href="tel:18002098282"
        className="flex items-center gap-unit-sm bg-tertiary text-on-tertiary font-medium px-unit-lg py-unit-md rounded-full hover:bg-tertiary/90 transition-colors whitespace-nowrap flex-shrink-0"
        data-testid="roadside-cta"
        aria-label="Call Tata Roadside Assistance: 1800 209 8282"
      >
        <span
          className="material-symbols-outlined text-[18px]"
          aria-hidden="true"
        >
          emergency
        </span>
        1800 209 8282
      </a>
    </section>
  );
}

// ---------------------------------------------------------------------------
// Quick service actions
// ---------------------------------------------------------------------------

const SERVICE_QUICK_ACTIONS = [
  "Check my vehicle service status",
  "Book a service slot in Bengaluru",
  "What is covered in my warranty?",
  "Explain my last invoice",
  "Is there a recall on my VIN?",
];

function ServiceQuickActions() {
  return (
    <section
      className="bg-surface-container-lowest border border-outline-variant border-dashed rounded-xl p-unit-md flex flex-col gap-unit-md items-center text-center min-h-[200px] justify-center"
      data-testid="service-empty-state"
    >
      <span
        className="material-symbols-outlined text-on-surface-variant text-[40px]"
        aria-hidden="true"
      >
        build_circle
      </span>
      <p className="font-mono text-label-mono text-on-surface-variant uppercase tracking-wider">
        Service status appears here
      </p>
      <div className="flex flex-col gap-unit-xs w-full max-w-xs">
        {SERVICE_QUICK_ACTIONS.map((action) => (
          <button
            key={action}
            className="text-body-sm text-primary border border-primary/30 rounded-lg px-unit-md py-unit-sm hover:bg-primary/5 transition-colors"
            data-testid="service-quick-action"
          >
            {action}
          </button>
        ))}
      </div>
    </section>
  );
}

// ---------------------------------------------------------------------------
// Accident modal trigger
// ---------------------------------------------------------------------------

function AccidentTrigger({
  onOpen,
}: {
  onOpen: () => void;
}) {
  return (
    <button
      onClick={onOpen}
      className="flex items-center gap-unit-sm border border-outline-variant rounded-xl px-unit-md py-unit-sm text-body-sm text-on-background hover:bg-surface-container-low transition-colors"
      data-testid="accident-button"
      aria-label="Report an accident"
    >
      <span
        className="material-symbols-outlined text-tertiary text-[20px]"
        aria-hidden="true"
      >
        car_crash
      </span>
      Report an Accident
    </button>
  );
}

// ---------------------------------------------------------------------------
// Page content (inside layout)
// ---------------------------------------------------------------------------

function ServiceContent() {
  const { visualPayload } = useConversationStore();
  const [showAccidentModal, setShowAccidentModal] = useState(false);

  const payloadData = (visualPayload?.data ?? {}) as Record<string, unknown>;
  const hasStatus = Boolean(payloadData.service_status || payloadData.stage);
  const hasInvoice = Boolean(
    payloadData.invoice_explanation || payloadData.invoice_id,
  );
  const hasRecall = visualPayload?.type === "recall_notice";
  const hasLoaner = visualPayload?.type === "loaner_card";

  return (
    <div className="px-unit-lg py-unit-lg space-y-unit-lg max-w-container mx-auto">
      {/* Heading */}
      <section>
        <h1
          className="font-display font-extrabold text-display-md text-on-background"
          data-testid="service-heading"
        >
          Service Centre
        </h1>
        <p className="text-body-lg text-on-surface-variant mt-unit-sm">
          Tata authorised service centres across India
        </p>
      </section>

      {/* Roadside emergency strip — always visible */}
      <RoadsideEmergencyStrip />

      {/* Action buttons */}
      <div className="flex flex-wrap gap-unit-sm">
        <AccidentTrigger onOpen={() => setShowAccidentModal(true)} />
      </div>

      {/* Recall notice (priority if present) */}
      {hasRecall && (
        <section aria-label="Recall notice" data-testid="recall-section">
          <RecallNotice data={payloadData} />
        </section>
      )}

      {/* Service status or stepper */}
      {hasStatus ? (
        <section aria-label="Service status" data-testid="service-status-section">
          <ServiceStatus data={payloadData} />
          <div className="mt-unit-md">
            <ServiceStepper currentStage={(payloadData.stage as string) ?? "received"} />
          </div>
        </section>
      ) : hasInvoice ? (
        <section aria-label="Invoice" data-testid="invoice-section">
          <EstimatedBillCard data={payloadData} />
        </section>
      ) : (
        <ServiceQuickActions />
      )}

      {/* Loaner card */}
      {hasLoaner && (
        <section aria-label="Loaner vehicle" data-testid="loaner-section">
          <LoanerCard data={payloadData} />
        </section>
      )}

      {/* Accident FNOL modal */}
      {showAccidentModal && (
        <div
          className="fixed inset-0 z-50 bg-black/50 flex items-center justify-center p-unit-md"
          role="dialog"
          aria-modal="true"
          aria-label="Accident reporting"
          data-testid="accident-modal"
        >
          <div className="bg-surface rounded-2xl shadow-float max-w-lg w-full max-h-[90vh] overflow-y-auto p-unit-lg relative">
            <button
              onClick={() => setShowAccidentModal(false)}
              className="absolute top-unit-md right-unit-md text-on-surface-variant hover:text-on-surface"
              aria-label="Close accident modal"
              data-testid="accident-modal-close"
            >
              <span className="material-symbols-outlined text-[24px]" aria-hidden="true">
                close
              </span>
            </button>
            <AccidentFnol data={payloadData} />
          </div>
        </div>
      )}
    </div>
  );
}

// ---------------------------------------------------------------------------
// Page export
// ---------------------------------------------------------------------------

export default function ServicePage() {
  return (
    <ConciergeLayout currentTab="service" currentStage="service">
      <ServiceContent />
    </ConciergeLayout>
  );
}
