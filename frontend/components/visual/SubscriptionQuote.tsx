"use client";

/**
 * SubscriptionQuote — Orix all-inclusive subscription quote card.
 * Visual hint: "subscription_quote"
 */

import { cn } from "@/lib/cn";
import { useState } from "react";

interface SubscriptionQuoteProps {
  data: Record<string, unknown>;
  onSendTurn?: (text: string) => void;
}

function fmt(n: number) {
  return n.toLocaleString("en-IN");
}

const TENURES = [18, 24, 36] as const;

export default function SubscriptionQuote({ data, onSendTurn }: SubscriptionQuoteProps) {
  const quote = data.quote as Record<string, unknown> | undefined;
  const compareTenures = data.compare_tenures as Record<string, unknown> | undefined;

  // Determine active tenure
  const defaultTenure = (quote?.tenure_months as number) ?? 24;
  const [selectedTenure, setSelectedTenure] = useState<number>(defaultTenure);

  // Tenures data
  const tenuresData = compareTenures?.tenures as Record<string, Record<string, unknown>> | undefined;
  const activeQuote = tenuresData
    ? tenuresData[String(selectedTenure)]
    : quote;

  const monthlyInr = (activeQuote?.monthly_inr as number) ?? 0;
  const breakdown = activeQuote?.breakdown as Record<string, number> | undefined;
  const city = (activeQuote?.city as string) ?? (quote?.city as string) ?? "";
  const modelId = (activeQuote?.model_id as string) ?? (quote?.model_id as string) ?? "";

  const INCLUDES = [
    "Vehicle",
    "Comprehensive insurance",
    "Maintenance",
    "Road tax",
    "24x7 roadside",
  ];

  return (
    <div className="bg-surface-container-lowest border border-outline-variant rounded-xl p-6 flex flex-col gap-4">
      {/* Header */}
      <div className="flex items-center justify-between">
        <p className="font-mono text-xs text-on-surface-variant uppercase tracking-wider">
          Subscription
        </p>
        <span className="text-xs bg-primary/10 text-primary rounded-full px-3 py-0.5 font-medium">
          Powered by Orix
        </span>
      </div>

      {/* Tenure tabs */}
      {tenuresData && (
        <div className="flex gap-1 bg-surface-container rounded-lg p-1">
          {TENURES.map((t) => (
            <button
              key={t}
              onClick={() => setSelectedTenure(t)}
              className={cn(
                "flex-1 rounded text-sm py-1.5 transition-colors font-mono",
                selectedTenure === t
                  ? "bg-primary text-on-primary"
                  : "text-on-surface-variant hover:text-on-surface",
              )}
            >
              {t}m
            </button>
          ))}
        </div>
      )}

      {/* Price */}
      <div>
        <p className="font-display text-4xl text-primary font-bold">
          {monthlyInr > 0 ? `₹${fmt(monthlyInr)}/mo` : "—"}
        </p>
        <p className="text-xs text-on-surface-variant mt-1">
          All-inclusive · {selectedTenure} months · 24,000 km/year
          {city && ` · ${city}`}
        </p>
      </div>

      {/* Includes */}
      <div className="border-t border-outline-variant pt-3">
        <p className="font-mono text-xs text-on-surface-variant uppercase tracking-wider mb-2">
          Included
        </p>
        <ul className="flex flex-col gap-1">
          {INCLUDES.map((item) => (
            <li key={item} className="flex items-center gap-2 text-sm text-on-surface">
              <span className="text-primary text-xs">✓</span>
              {item}
            </li>
          ))}
        </ul>
        <p className="text-xs text-on-surface-variant mt-2">
          Excess km: ₹4.50/km. Cancel after 12 months with 1 month notice.
        </p>
      </div>

      {/* Breakdown */}
      {breakdown && (
        <div className="border-t border-outline-variant pt-3 flex flex-col gap-1">
          <p className="font-mono text-xs text-on-surface-variant uppercase tracking-wider mb-1">
            Breakdown
          </p>
          {Object.entries(breakdown).map(([key, val]) => (
            <div key={key} className="flex justify-between text-sm">
              <span className="text-on-surface-variant capitalize">{key.replace(/_inr$/, "").replace(/_/g, " ")}</span>
              <span className="font-mono text-on-surface">₹{fmt(val as number)}</span>
            </div>
          ))}
        </div>
      )}

      {onSendTurn && (
        <button
          onClick={() => onSendTurn(`Draft subscription contract for ${modelId} in ${city} for ${selectedTenure} months`)}
          className="w-full rounded-lg bg-primary text-on-primary text-sm py-2.5 hover:bg-primary/90 transition-colors"
        >
          Proceed with subscription
        </button>
      )}
    </div>
  );
}
