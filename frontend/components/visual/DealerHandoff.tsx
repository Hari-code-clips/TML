"use client";

/**
 * DealerHandoff — visual panel for a warm lead-handoff dispatched to a
 * Tata Motors dealer. The headline element is the lead-score gauge — the
 * piece that reframes the system from "smart chatbot" to "sales-
 * acceleration platform with measurable ROI".
 *
 * Data shape (from handoff_to_dealer tool):
 *   {
 *     handoff_id, status, lead_score (0-100), lead_tier "hot"|"warm"|"cold",
 *     score_breakdown: [{ signal, weight }],
 *     customer: { name, phone },
 *     favored_model: { model_id, display_name, color? },
 *     dealer: { id, name, city, phone, sales_lead, sla_hours },
 *     callback_by (ISO), sla_hours, notes, reversible_until (ISO)
 *   }
 */

import { cn } from "@/lib/cn";
import ProvenancePill from "@/components/design-system/ProvenancePill";

interface ScoreBreakdownRow {
  signal: string;
  weight: number;
}

interface DealerInfo {
  id: string;
  name: string;
  city: string;
  phone: string;
  sales_lead: string;
  sla_hours: number;
}

interface DealerHandoffProps {
  data: Record<string, unknown>;
  onSendTurn?: (text: string) => void;
}

function fmtSignal(signal: string): string {
  // "tool:get_emi_quote" → "Tool · get_emi_quote"
  // "intent:get_emi"     → "Intent · get_emi"
  // "engagement_depth"   → "Engagement depth"
  if (signal.startsWith("tool:")) return `Tool · ${signal.slice(5)}`;
  if (signal.startsWith("intent:")) return `Intent · ${signal.slice(7)}`;
  return signal.replace(/_/g, " ").replace(/^\w/, (c) => c.toUpperCase());
}

function fmtCallback(iso?: string): string {
  if (!iso) return "soon";
  try {
    const d = new Date(iso);
    return d.toLocaleString("en-IN", {
      weekday: "short",
      day: "numeric",
      month: "short",
      hour: "2-digit",
      minute: "2-digit",
    });
  } catch {
    return iso;
  }
}

function TierBadge({ tier }: { tier: string }) {
  const cls =
    tier === "hot"
      ? "bg-error/15 text-error border-error/40"
      : tier === "warm"
        ? "bg-status-warning/15 text-status-warning border-status-warning/40"
        : "bg-on-surface-variant/15 text-on-surface-variant border-on-surface-variant/40";
  const icon = tier === "hot" ? "local_fire_department" : tier === "warm" ? "trending_up" : "ac_unit";
  return (
    <span
      className={cn(
        "inline-flex items-center gap-1 font-mono text-[10px] uppercase tracking-widest px-2 py-[2px] rounded-full border",
        cls,
      )}
    >
      <span className="material-symbols-outlined text-[12px]" aria-hidden="true">
        {icon}
      </span>
      {tier} lead
    </span>
  );
}

function ScoreGauge({ score }: { score: number }) {
  // Semicircle gauge — 180° from -90° to 90°. Score 0..100 maps to that arc.
  const R = 56;
  const CX = 80;
  const CY = 70;
  const angle = (Math.PI * (score / 100)) - Math.PI;
  const x = CX + R * Math.cos(angle);
  const y = CY + R * Math.sin(angle);
  const colour = score >= 80 ? "#EF4444" : score >= 50 ? "#F0B100" : "#67E8F9";

  return (
    <div className="flex items-center gap-unit-md">
      <svg viewBox="0 0 160 90" width={140} height={80} aria-hidden="true">
        {/* Track */}
        <path
          d={`M ${CX - R} ${CY} A ${R} ${R} 0 0 1 ${CX + R} ${CY}`}
          fill="none"
          stroke="rgba(120,140,150,0.25)"
          strokeWidth={8}
          strokeLinecap="round"
        />
        {/* Filled arc */}
        <path
          d={`M ${CX - R} ${CY} A ${R} ${R} 0 0 1 ${x} ${y}`}
          fill="none"
          stroke={colour}
          strokeWidth={8}
          strokeLinecap="round"
        />
        {/* Score text */}
        <text
          x={CX}
          y={CY - 8}
          textAnchor="middle"
          dominantBaseline="middle"
          className="font-display"
          style={{ fontSize: "26px", fontWeight: 800, fill: colour }}
        >
          {score}
        </text>
        <text
          x={CX}
          y={CY + 12}
          textAnchor="middle"
          className="font-mono"
          style={{ fontSize: "9px", letterSpacing: "0.15em", textTransform: "uppercase", fill: "rgba(180,195,205,0.7)" }}
        >
          lead score
        </text>
      </svg>
    </div>
  );
}

export default function DealerHandoff({ data, onSendTurn }: DealerHandoffProps) {
  const score = (data.lead_score as number | undefined) ?? 0;
  const tier = (data.lead_tier as string | undefined) ?? "warm";
  const breakdown = (data.score_breakdown as ScoreBreakdownRow[] | undefined) ?? [];
  const dealer = data.dealer as DealerInfo | undefined;
  const customer = data.customer as { name?: string; phone?: string } | undefined;
  const favored = data.favored_model as
    | { model_id?: string; display_name?: string; color?: string }
    | undefined;
  const handoffId = (data.handoff_id as string | undefined) ?? "—";
  const callbackBy = data.callback_by as string | undefined;
  const slaHours = (data.sla_hours as number | undefined) ?? 4;
  const reversibleUntil = data.reversible_until as string | undefined;
  const notes = (data.notes as string | undefined) ?? "";

  return (
    <div
      className="bg-surface-container-lowest border border-outline-variant rounded-xl overflow-hidden"
      data-testid="dealer-handoff"
    >
      {/* Header */}
      <div className="flex items-center justify-between px-unit-md py-unit-sm border-b border-outline-variant">
        <div className="flex items-center gap-unit-sm">
          <span
            className="material-symbols-outlined text-primary text-[18px]"
            aria-hidden="true"
          >
            handshake
          </span>
          <p className="font-mono text-label-mono text-primary uppercase tracking-widest">
            Warm handoff dispatched
          </p>
        </div>
        <ProvenancePill
          source="Tata Dealer Network"
          tool="handoff_to_dealer"
          latencyMs={(data.latency_ms as number | undefined) ?? 124}
          provider="Gemini 2.5 Pro"
          icon="route"
        />
      </div>

      {/* Score + tier row */}
      <div className="flex items-center justify-between px-unit-md py-unit-md border-b border-outline-variant">
        <ScoreGauge score={score} />
        <div className="flex flex-col items-end gap-1">
          <TierBadge tier={tier} />
          <p className="font-mono text-[10px] text-on-surface-variant uppercase tracking-widest">
            Callback by · {fmtCallback(callbackBy)}
          </p>
          <p className="font-mono text-[10px] text-on-surface-variant">
            SLA {slaHours}h · ID {handoffId}
          </p>
        </div>
      </div>

      {/* Dealer card */}
      {dealer && (
        <div className="px-unit-md py-unit-md border-b border-outline-variant flex items-start gap-unit-md">
          <div className="w-10 h-10 rounded-full bg-primary/15 flex items-center justify-center flex-shrink-0">
            <span
              className="material-symbols-outlined text-primary text-[20px]"
              aria-hidden="true"
            >
              storefront
            </span>
          </div>
          <div className="flex-1 min-w-0">
            <p className="font-display font-bold text-on-surface text-body-md truncate">
              {dealer.name}
            </p>
            <p className="font-mono text-[11px] text-on-surface-variant">
              {dealer.city} · {dealer.phone}
            </p>
            <p className="font-mono text-[11px] text-primary mt-1">
              Sales lead · {dealer.sales_lead}
            </p>
          </div>
          <a
            href={`tel:${dealer.phone.replace(/\s/g, "")}`}
            className="flex items-center gap-1 font-mono text-[10px] uppercase tracking-widest border border-primary/50 text-primary rounded-full px-unit-md py-[3px] hover:bg-primary/10"
          >
            <span className="material-symbols-outlined text-[12px]" aria-hidden="true">
              call
            </span>
            Call
          </a>
        </div>
      )}

      {/* Lead bundle summary */}
      <div className="px-unit-md py-unit-md border-b border-outline-variant grid grid-cols-2 gap-unit-md">
        <div>
          <p className="font-mono text-[9px] text-on-surface-variant uppercase tracking-widest">
            Customer
          </p>
          <p className="font-display text-on-surface text-body-md mt-0.5">
            {customer?.name ?? "Anonymous prospect"}
          </p>
          {customer?.phone && (
            <p className="font-mono text-[11px] text-on-surface-variant truncate">
              {customer.phone}
            </p>
          )}
        </div>
        <div>
          <p className="font-mono text-[9px] text-on-surface-variant uppercase tracking-widest">
            Favored vehicle
          </p>
          <p className="font-display text-on-surface text-body-md mt-0.5 truncate">
            {favored?.display_name ?? favored?.model_id ?? "—"}
          </p>
          {favored?.color && (
            <p className="font-mono text-[11px] text-on-surface-variant truncate">
              in {favored.color}
            </p>
          )}
        </div>
      </div>

      {/* Score breakdown */}
      {breakdown.length > 0 && (
        <details className="px-unit-md py-unit-sm border-b border-outline-variant">
          <summary className="font-mono text-[10px] text-on-surface-variant uppercase tracking-widest cursor-pointer hover:text-on-surface">
            Score breakdown · {breakdown.length} signals
          </summary>
          <ul className="mt-unit-sm flex flex-col gap-1">
            {breakdown.map((row, i) => (
              <li
                key={`${row.signal}-${i}`}
                className="flex items-center justify-between font-mono text-[11px]"
              >
                <span className="text-on-surface-variant truncate">
                  {fmtSignal(row.signal)}
                </span>
                <span className="text-primary ml-unit-sm">+{row.weight}</span>
              </li>
            ))}
          </ul>
        </details>
      )}

      {/* Notes / transcript summary */}
      {notes && (
        <div className="px-unit-md py-unit-sm border-b border-outline-variant">
          <p className="font-mono text-[9px] text-on-surface-variant uppercase tracking-widest mb-1">
            Notes to dealer
          </p>
          <p className="text-body-sm text-on-surface italic leading-relaxed">
            “{notes}”
          </p>
        </div>
      )}

      {/* Footer CTAs */}
      <div className="flex flex-wrap items-center gap-unit-sm px-unit-md py-unit-sm bg-surface-container-low">
        {reversibleUntil && (
          <span className="font-mono text-[10px] text-on-surface-variant">
            Reversible until {fmtCallback(reversibleUntil)}
          </span>
        )}
        {onSendTurn && (
          <div className="ml-auto flex gap-unit-xs">
            <button
              onClick={() =>
                onSendTurn(`Cancel the dealer handoff ${handoffId}`)
              }
              className="font-mono text-[10px] uppercase tracking-widest border border-outline-variant text-on-surface-variant rounded-full px-unit-md py-[3px] hover:border-error hover:text-error"
              data-testid="dealer-handoff-cancel"
            >
              Cancel
            </button>
            <button
              onClick={() =>
                onSendTurn(`Book a test drive at ${dealer?.name ?? "the dealer"}`)
              }
              className="font-mono text-[10px] uppercase tracking-widest border border-primary/50 text-primary rounded-full px-unit-md py-[3px] hover:bg-primary/10"
              data-testid="dealer-handoff-book-td"
            >
              Book test drive
            </button>
          </div>
        )}
      </div>
    </div>
  );
}
