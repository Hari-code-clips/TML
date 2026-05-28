"use client";

/**
 * /quote — Lifecycle tab 2: Configure & Quote.
 *
 * Agents: Finance (EMI/insurance), Subscription (Orix), Exchange Valuator.
 *
 * Layout (desktop 3-column):
 *   [EmiPanel] [InsurancePanel] [ExchangePanel]
 *   Subscription row below
 *   Concierge drawer (right rail, via ConciergeLayout)
 */

import ConciergeLayout from "@/components/concierge/ConciergeLayout";
import EmiPanel from "@/components/visual/EmiPanel";
import InsurancePanel from "@/components/visual/InsurancePanel";
import ExchangePanel from "@/components/visual/ExchangePanel";
import SubscriptionQuote from "@/components/visual/SubscriptionQuote";
import { useConversationStore } from "@/lib/store";

// ---------------------------------------------------------------------------
// Empty state panel shared helper
// ---------------------------------------------------------------------------

function EmptyFinancePanel({
  label,
  icon,
  hint,
}: {
  label: string;
  icon: string;
  hint: string;
}) {
  return (
    <div
      className="bg-surface-container-lowest border border-outline-variant border-dashed rounded-xl p-unit-lg flex flex-col gap-unit-sm min-h-[200px] items-center justify-center text-center"
      data-testid={`empty-panel-${label.toLowerCase().replace(/\s+/g, "-")}`}
    >
      <span
        className="material-symbols-outlined text-on-surface-variant text-[32px]"
        aria-hidden="true"
      >
        {icon}
      </span>
      <p className="font-mono text-label-mono text-on-surface-variant uppercase tracking-wider">
        {label}
      </p>
      <p className="text-body-sm text-on-surface-variant leading-relaxed">{hint}</p>
    </div>
  );
}

// ---------------------------------------------------------------------------
// Page content (inside layout)
// ---------------------------------------------------------------------------

function QuoteContent() {
  const { visualPayload } = useConversationStore();

  const financeData = (visualPayload?.data ?? {}) as Record<string, unknown>;
  const emiData = financeData.emi_quote as Record<string, unknown> | null ?? null;
  const insuranceData = financeData.insurance_quote as Record<string, unknown> | null ?? null;
  const exchangeData = financeData.exchange_valuation as Record<string, unknown> | null ?? null;
  const hasSubscription = Boolean(
    financeData.quote || financeData.monthly_inr || financeData.compare_tenures,
  );

  // The model ID may come from the top-level payload or nested
  const modelName = (financeData.model_id as string) ?? "";
  const displayName = modelName
    ? modelName.replace(/_/g, " ").replace(/\b\w/g, (c) => c.toUpperCase())
    : "Configure and Quote";

  return (
    <div className="px-unit-lg py-unit-lg space-y-unit-lg max-w-container mx-auto">
      {/* Heading */}
      <section>
        <h1
          className="font-display font-extrabold text-display-md text-on-background"
          data-testid="quote-heading"
        >
          {displayName}
        </h1>
        <p className="text-body-lg text-on-surface-variant mt-unit-sm">
          Powered by Tata Capital · Tata AIG · Orix
        </p>
      </section>

      {/* Three-column finance grid */}
      <section
        className="grid grid-cols-1 md:grid-cols-3 gap-unit-md"
        aria-label="Finance panels"
        data-testid="finance-panels"
      >
        {/* EMI */}
        <div data-testid="emi-column">
          {emiData ? (
            <EmiPanel data={emiData} />
          ) : (
            <EmptyFinancePanel
              label="EMI Calculator"
              icon="calculate"
              hint={`Ask: EMI for Nexon EV 22 lakh, 7 years, 20% down`}
            />
          )}
        </div>

        {/* Insurance */}
        <div data-testid="insurance-column">
          {insuranceData ? (
            <InsurancePanel data={insuranceData} />
          ) : (
            <EmptyFinancePanel
              label="Insurance Quote"
              icon="health_and_safety"
              hint={`Ask: Insurance for Curvv EV in Bengaluru`}
            />
          )}
        </div>

        {/* Exchange */}
        <div data-testid="exchange-column">
          {exchangeData ? (
            <ExchangePanel data={exchangeData} />
          ) : (
            <EmptyFinancePanel
              label="Exchange Valuation"
              icon="swap_horiz"
              hint={`Ask: Trade-in value of my Honda City 2019`}
            />
          )}
        </div>
      </section>

      {/* Subscription row */}
      {hasSubscription && (
        <section aria-label="Subscription quote" data-testid="subscription-row">
          <SubscriptionQuote data={financeData} />
        </section>
      )}

      {/* Sustainability badges */}
      <div className="flex flex-wrap gap-unit-sm">
        <span
          className="flex items-center gap-unit-xs text-label-mono text-on-surface border border-outline-variant rounded-full px-unit-md py-[6px] bg-surface-container-lowest"
          data-testid="sustainability-badge-warranty"
        >
          <span className="material-symbols-outlined text-[14px] text-primary" aria-hidden="true">
            verified_user
          </span>
          Lifetime HV Battery Warranty
        </span>
        <span
          className="flex items-center gap-unit-xs text-label-mono text-on-surface border border-outline-variant rounded-full px-unit-md py-[6px] bg-surface-container-lowest"
          data-testid="sustainability-badge-charging"
        >
          <span className="material-symbols-outlined text-[14px] text-primary" aria-hidden="true">
            ev_station
          </span>
          26,000+ charging stations
        </span>
      </div>
    </div>
  );
}

// ---------------------------------------------------------------------------
// Page export
// ---------------------------------------------------------------------------

export default function QuotePage() {
  return (
    <ConciergeLayout currentTab="quote" currentStage="research">
      <QuoteContent />
    </ConciergeLayout>
  );
}
