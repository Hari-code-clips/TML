"use client";

import { cn } from "@/lib/cn";
import type { TierBenefit } from "./TierCard";

interface ComparisonTableProps {
  silverBenefits: TierBenefit[];
  goldBenefits: TierBenefit[];
  platinumBenefits: TierBenefit[];
}

const CHECK = (
  <span className="material-symbols-outlined text-[16px] text-status-success" aria-label="Included">
    check_circle
  </span>
);
const CROSS = (
  <span className="material-symbols-outlined text-[16px] text-on-surface-variant/30" aria-label="Not included">
    remove
  </span>
);

function ValueCell({
  benefit,
  tierStyle,
}: {
  benefit: TierBenefit;
  tierStyle: string;
}) {
  if (!benefit.included) return <td className="px-4 py-3 text-center">{CROSS}</td>;

  if (benefit.value !== null && benefit.value !== undefined) {
    return (
      <td className="px-4 py-3 text-center">
        <span className={cn("font-mono text-xs font-semibold", tierStyle)}>
          {benefit.value === 0 ? "Unlimited" : String(benefit.value)}
        </span>
      </td>
    );
  }

  return <td className="px-4 py-3 text-center">{CHECK}</td>;
}

export default function ComparisonTable({
  silverBenefits,
  goldBenefits,
  platinumBenefits,
}: ComparisonTableProps) {
  // Build a unified benefit row list keyed by key
  const benefitKeys = silverBenefits.map((b) => b.key);

  const silverMap = Object.fromEntries(silverBenefits.map((b) => [b.key, b]));
  const goldMap = Object.fromEntries(goldBenefits.map((b) => [b.key, b]));
  const platinumMap = Object.fromEntries(platinumBenefits.map((b) => [b.key, b]));

  return (
    <div className="overflow-x-auto" data-testid="plus-comparison-table">
      <table className="w-full border-collapse text-sm">
        <thead>
          <tr className="border-b border-outline-variant">
            <th className="px-4 py-3 text-left font-mono text-[10px] uppercase tracking-widest text-on-surface-variant w-1/2">
              Benefit
            </th>
            <th className="px-4 py-3 text-center font-mono text-[10px] uppercase tracking-widest text-[#C0C0C0]">
              Silver
            </th>
            <th className="px-4 py-3 text-center font-mono text-[10px] uppercase tracking-widest text-[#F0B100]">
              Gold
            </th>
            <th className="px-4 py-3 text-center font-mono text-[10px] uppercase tracking-widest text-primary">
              Platinum
            </th>
          </tr>
        </thead>
        <tbody>
          {benefitKeys.map((key, idx) => {
            const s = silverMap[key];
            const g = goldMap[key];
            const p = platinumMap[key];
            if (!s) return null;
            return (
              <tr
                key={key}
                className={cn(
                  "border-b border-outline-variant/40",
                  idx % 2 === 0 ? "bg-surface-container-low/30" : "",
                )}
              >
                <td className="px-4 py-3 text-on-surface-variant text-body-sm">
                  {s.label}
                </td>
                <ValueCell benefit={s} tierStyle="text-[#C0C0C0]" />
                <ValueCell benefit={g ?? s} tierStyle="text-[#F0B100]" />
                <ValueCell benefit={p ?? s} tierStyle="text-primary" />
              </tr>
            );
          })}
          {/* Price row */}
          <tr className="border-t-2 border-outline-variant bg-surface-container">
            <td className="px-4 py-4 font-mono text-[10px] uppercase tracking-widest text-on-surface-variant">
              Annual Price
            </td>
            <td className="px-4 py-4 text-center font-mono font-bold text-[#C0C0C0]">&#8377;4,999</td>
            <td className="px-4 py-4 text-center font-mono font-bold text-[#F0B100]">&#8377;14,999</td>
            <td className="px-4 py-4 text-center font-mono font-bold text-primary">&#8377;39,999</td>
          </tr>
        </tbody>
      </table>
    </div>
  );
}
