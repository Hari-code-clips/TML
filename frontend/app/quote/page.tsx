"use client";

/**
 * /quote — Dark command-center quote surface.
 * Three cards side-by-side: Tata Capital | Tata AIG | Tata Motors Assured
 * Matches screenshot 11.18.30.
 */

import { useState } from "react";
import ConciergeLayout from "@/components/concierge/ConciergeLayout";
import EmiPanel from "@/components/visual/EmiPanel";
import InsurancePanel from "@/components/visual/InsurancePanel";
import ExchangePanel from "@/components/visual/ExchangePanel";
import { useConversationStore } from "@/lib/store";
import { cn } from "@/lib/cn";

// ---------------------------------------------------------------------------
// Static demo: Tata Capital card
// ---------------------------------------------------------------------------

function TataCapitalCard() {
  const [tenure, setTenure] = useState(5);
  const [loanType, setLoanType] = useState<"standard" | "step-up" | "balloon">("standard");

  const emi = Math.round(3200000 / (tenure * 12) * 1.08); // rough formula

  return (
    <div className="bg-surface-container-low border border-outline-variant rounded-xl p-unit-lg flex flex-col gap-unit-md" data-testid="tata-capital-card">
      <div className="flex items-center justify-between">
        <div>
          <h2 className="font-display font-bold text-headline-sm text-on-surface">Tata Capital</h2>
          <p className="font-mono text-label-mono text-primary uppercase tracking-widest mt-1">FINANCING PARTNER</p>
        </div>
        <span className="material-symbols-outlined text-[28px] text-primary" aria-hidden="true">account_balance</span>
      </div>

      {/* Tenure slider */}
      <div>
        <div className="flex items-center justify-between mb-unit-sm">
          <span className="text-body-sm text-on-surface-variant">Tenure (Years)</span>
          <span className="font-mono text-body-sm text-on-surface font-bold">{tenure} YRS</span>
        </div>
        <input
          type="range"
          min={1}
          max={7}
          value={tenure}
          onChange={(e) => setTenure(Number(e.target.value))}
          aria-label="Loan tenure in years"
          className="w-full h-1.5 rounded-full appearance-none cursor-pointer"
          style={{
            background: `linear-gradient(to right, #67E8F9 ${((tenure - 1) / 6) * 100}%, #1A232A ${((tenure - 1) / 6) * 100}%)`,
            accentColor: "#67E8F9",
          }}
        />
      </div>

      {/* Loan type pills */}
      <div className="flex gap-unit-xs">
        {(["standard", "step-up", "balloon"] as const).map((type) => (
          <button
            key={type}
            onClick={() => setLoanType(type)}
            className={cn(
              "flex-1 py-[6px] rounded text-body-sm font-medium transition-colors border",
              loanType === type
                ? "bg-primary text-on-primary border-primary"
                : "border-outline-variant text-on-surface-variant hover:border-primary/50 hover:text-on-surface",
            )}
          >
            {type.charAt(0).toUpperCase() + type.slice(1)}
          </button>
        ))}
      </div>

      {/* Divider */}
      <div className="border-t border-outline-variant" />

      {/* EMI */}
      <div className="flex items-end justify-between">
        <div>
          <p className="font-mono text-label-mono text-on-surface-variant uppercase tracking-widest">Estimated EMI</p>
          <p className="font-display font-extrabold text-primary" style={{ fontSize: "32px", lineHeight: 1.1 }}>
            <span className="text-[22px]">&#8377;</span>{emi.toLocaleString("en-IN")}
            <span className="text-[16px] text-on-surface-variant font-mono font-normal">/mo</span>
          </p>
        </div>
        <button className="px-unit-md py-unit-sm bg-primary text-on-primary rounded font-mono text-label-mono tracking-wider hover:shadow-glow transition-all">
          Apply Now
        </button>
      </div>
    </div>
  );
}

// ---------------------------------------------------------------------------
// Tata AIG card
// ---------------------------------------------------------------------------

const ADDONS = [
  { key: "zero-dep",   label: "Zero Depreciation",  price: 8400 },
  { key: "engine",     label: "Engine Protection",   price: 3200 },
  { key: "rti",        label: "Return to Invoice",   price: 5100 },
];

function TataAIGCard() {
  const [selected, setSelected] = useState<Set<string>>(new Set());

  const total = 47590 + [...selected].reduce((acc, k) => {
    return acc + (ADDONS.find((a) => a.key === k)?.price ?? 0);
  }, 0);

  return (
    <div className="bg-surface-container-low border border-outline-variant rounded-xl p-unit-lg flex flex-col gap-unit-md" data-testid="tata-aig-card">
      <div className="flex items-center justify-between">
        <div>
          <h2 className="font-display font-bold text-headline-sm text-on-surface">Tata AIG</h2>
          <p className="font-mono text-label-mono text-primary uppercase tracking-widest mt-1">INSURANCE PARTNER</p>
        </div>
        <span className="material-symbols-outlined text-[28px] text-primary" aria-hidden="true">shield</span>
      </div>

      {/* Add-ons */}
      <div className="flex flex-col gap-unit-sm">
        {ADDONS.map((addon) => {
          const isChecked = selected.has(addon.key);
          return (
            <label
              key={addon.key}
              className="flex items-center justify-between cursor-pointer group"
            >
              <div className="flex items-center gap-unit-sm">
                <div
                  className={cn(
                    "w-5 h-5 rounded border-2 flex items-center justify-center transition-colors flex-shrink-0",
                    isChecked ? "border-primary bg-primary" : "border-outline-variant group-hover:border-primary/60",
                  )}
                  aria-hidden="true"
                >
                  {isChecked && (
                    <span className="material-symbols-outlined text-on-primary text-[14px]">check</span>
                  )}
                </div>
                <span className="text-body-sm text-on-surface">{addon.label}</span>
              </div>
              <span className="font-mono text-label-mono text-on-surface-variant">
                &#8377;{addon.price.toLocaleString("en-IN")}
              </span>
              <input
                type="checkbox"
                checked={isChecked}
                onChange={(e) => {
                  const next = new Set(selected);
                  if (e.target.checked) next.add(addon.key); else next.delete(addon.key);
                  setSelected(next);
                }}
                className="sr-only"
                aria-label={addon.label}
              />
            </label>
          );
        })}
      </div>

      <div className="border-t border-outline-variant" />

      {/* Premium Total */}
      <div className="flex items-end justify-between">
        <div>
          <p className="font-mono text-label-mono text-on-surface-variant uppercase tracking-widest">Premium Total</p>
          <p className="font-display font-extrabold text-tertiary" style={{ fontSize: "32px", lineHeight: 1.1 }}>
            <span className="text-[22px]">&#8377;</span>{total.toLocaleString("en-IN")}
            <span className="text-[16px] text-on-surface-variant font-mono font-normal">/yr</span>
          </p>
        </div>
        <button className="px-unit-md py-unit-sm border border-tertiary text-tertiary rounded font-mono text-label-mono tracking-wider hover:bg-tertiary/10 transition-colors">
          Details
        </button>
      </div>
    </div>
  );
}

// ---------------------------------------------------------------------------
// Tata Motors Assured card
// ---------------------------------------------------------------------------

function TataAssuredCard() {
  return (
    <div className="bg-surface-container-low border border-outline-variant rounded-xl p-unit-lg flex flex-col gap-unit-md" data-testid="tata-assured-card">
      <div className="flex items-center justify-between">
        <div>
          <h2 className="font-display font-bold text-headline-sm text-on-surface">Tata Motors Assured</h2>
          <p className="font-mono text-label-mono text-alert uppercase tracking-widest mt-1">EXCHANGE PROGRAM</p>
        </div>
        <span className="material-symbols-outlined text-[28px] text-alert" aria-hidden="true">sync_alt</span>
      </div>

      {/* Valuation block */}
      <div className="bg-surface-container border border-outline-variant rounded-lg p-unit-md">
        <p className="font-mono text-label-mono text-on-surface-variant mb-unit-xs">Your Vehicle Valuation</p>
        <div className="flex items-baseline justify-between">
          <span className="text-body-md text-on-surface font-medium">Nexon EV (2021)</span>
          <span className="font-display font-extrabold text-alert text-[22px]">&#8377;9,45,000</span>
        </div>
      </div>

      {/* Valuation status bar */}
      <div>
        <p className="font-mono text-label-mono text-on-surface-variant mb-unit-xs">Valuation Status</p>
        <div className="h-1.5 bg-surface-container-high rounded-full overflow-hidden">
          <div className="h-full rounded-full bg-status-success" style={{ width: "75%" }} />
        </div>
        <p className="font-mono text-[11px] text-status-success mt-unit-xs">
          Physical inspection scheduled for today, 4 PM
        </p>
      </div>

      <div className="border-t border-outline-variant" />

      {/* CTA */}
      <button className="w-full py-unit-sm bg-on-surface text-on-primary-container rounded font-mono text-label-mono tracking-widest hover:bg-on-surface/90 transition-colors" style={{ backgroundColor: "#E6EEF2", color: "#0A0F12" }}>
        CONFIRM EXCHANGE VALUE
      </button>
    </div>
  );
}

// ---------------------------------------------------------------------------
// Page content
// ---------------------------------------------------------------------------

function QuoteContent() {
  const { visualPayload } = useConversationStore();

  const financeData = (visualPayload?.data ?? {}) as Record<string, unknown>;
  const emiData = financeData.emi_quote as Record<string, unknown> | null ?? null;
  const insuranceData = financeData.insurance_quote as Record<string, unknown> | null ?? null;
  const exchangeData = financeData.exchange_valuation as Record<string, unknown> | null ?? null;

  const modelName = (financeData.model_id as string) ?? "";
  const displayName = modelName
    ? modelName.replace(/_/g, " ").replace(/\b\w/g, (c) => c.toUpperCase())
    : "Tata Curvv EV";

  return (
    <div className="px-unit-lg py-unit-lg space-y-unit-lg max-w-container mx-auto">
      {/* Heading */}
      <section>
        <h1
          className="font-display font-extrabold text-on-surface"
          style={{ fontSize: "clamp(28px, 4vw, 48px)", lineHeight: 1.1 }}
          data-testid="quote-heading"
        >
          Quotes for {displayName}
        </h1>
        <p className="font-mono text-body-sm text-on-surface-variant mt-unit-sm">
          Configuration ID: #CURV-V-2024. Review customized financing, insurance
          packages, and exchange valuations for your selection.
        </p>
      </section>

      {/* Three-column finance grid */}
      <section
        className="grid grid-cols-1 md:grid-cols-3 gap-unit-md"
        aria-label="Finance panels"
        data-testid="finance-panels"
      >
        {emiData ? (
          <div data-testid="emi-column"><EmiPanel data={emiData} /></div>
        ) : (
          <TataCapitalCard />
        )}
        {insuranceData ? (
          <div data-testid="insurance-column"><InsurancePanel data={insuranceData} /></div>
        ) : (
          <TataAIGCard />
        )}
        {exchangeData ? (
          <div data-testid="exchange-column"><ExchangePanel data={exchangeData} /></div>
        ) : (
          <TataAssuredCard />
        )}
      </section>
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
