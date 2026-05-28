"use client";

/**
 * EmiPanelMini — compact EMI panel for emi_panel visual payload.
 * Big EMI in font-display text-display-md text-primary, supporting rows below.
 */

import { cn } from "@/lib/cn";

interface EmiData {
  emi_inr?: number;
  loan_amount_inr?: number;
  tenure_months?: number;
  interest_rate?: number;
  down_payment_inr?: number;
  model_name?: string;
  [key: string]: unknown;
}

interface EmiPanelMiniProps {
  data: EmiData;
}

export default function EmiPanelMini({ data }: EmiPanelMiniProps) {
  const emi = data.emi_inr ?? 0;
  const tenure = data.tenure_months ?? 60;
  const rate = data.interest_rate ?? 8.85;
  const loan = data.loan_amount_inr ?? 0;
  const down = data.down_payment_inr ?? 0;

  return (
    <div
      className={cn(
        "bg-surface-container-lowest border border-outline-variant rounded-lg p-unit-lg",
        "flex flex-col gap-unit-md",
      )}
    >
      {/* Header */}
      <div>
        <p className="font-mono text-label-mono text-on-surface-variant uppercase tracking-wider">
          EMI via Tata Capital
        </p>
        <p className="font-display text-display-md text-primary mt-unit-xs">
          {emi > 0
            ? `₹${emi.toLocaleString("en-IN")}/mo`
            : "—"}
        </p>
      </div>

      {/* Data rows */}
      <div className="divide-y divide-outline-variant">
        <DataRow label="Tenure" value={`${tenure} months`} />
        <DataRow label="Interest Rate" value={`${rate}% p.a.`} mono />
        {loan > 0 && (
          <DataRow
            label="Loan Amount"
            value={`₹${loan.toLocaleString("en-IN")}`}
            mono
          />
        )}
        {down > 0 && (
          <DataRow
            label="Down Payment"
            value={`₹${down.toLocaleString("en-IN")}`}
            mono
          />
        )}
      </div>
    </div>
  );
}

function DataRow({
  label,
  value,
  mono = false,
}: {
  label: string;
  value: string;
  mono?: boolean;
}) {
  return (
    <div className="flex justify-between items-center py-unit-xs">
      <span className="font-mono text-label-mono text-on-surface-variant uppercase tracking-wider">
        {label}
      </span>
      <span
        className={cn(
          "text-on-surface",
          mono
            ? "font-mono text-body-sm"
            : "font-body text-body-sm",
        )}
      >
        {value}
      </span>
    </div>
  );
}
