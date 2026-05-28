"use client";

/**
 * RecallNotice — affected/not-affected status + severity badge + repair slot.
 * visual_hint: "recall_notice"
 */

interface RecallDetail {
  recall_id: string;
  model_id: string;
  issue: string;
  severity: string;
  announced_on?: string;
  fix_window_days?: number;
}

interface Props {
  data: Record<string, unknown>;
}

function SeverityBadge({ severity }: { severity: string }) {
  const styles: Record<string, string> = {
    critical: "bg-red-100 text-red-700 border border-red-300",
    safety: "bg-amber-100 text-amber-700 border border-amber-300",
    service: "bg-blue-100 text-blue-700 border border-blue-300",
  };
  const labels: Record<string, string> = {
    critical: "CRITICAL",
    safety: "Safety",
    service: "Service",
  };
  const cls = styles[severity] ?? "bg-surface-container text-on-surface-variant";
  return (
    <span className={`text-[11px] font-bold px-2 py-0.5 rounded-full ${cls}`}>
      {labels[severity] ?? severity.toUpperCase()}
    </span>
  );
}

export default function RecallNotice({ data }: Props) {
  const vin = data.vin as string;
  const affected = data.affected as boolean;
  const count = (data.recall_count as number) ?? 0;
  const recalls = (data.recall_details as RecallDetail[]) ?? [];
  const repairSlot = data.repair_slot as Record<string, unknown> | null;

  if (!affected) {
    return (
      <div className="bg-emerald-50 border border-emerald-200 rounded-xl p-4 space-y-1">
        <div className="flex items-center gap-2">
          <span className="text-2xl">✓</span>
          <p className="font-semibold text-emerald-700">No Recalls</p>
        </div>
        <p className="text-body-sm text-emerald-600">
          {vin} is not affected by any open Tata Motors safety recalls.
        </p>
      </div>
    );
  }

  return (
    <div className="space-y-3">
      <div className="bg-red-50 border border-red-200 rounded-xl p-4">
        <div className="flex items-center gap-2 mb-1">
          <span className="text-xl">⚠</span>
          <p className="font-semibold text-red-700">
            {count} Recall{count !== 1 ? "s" : ""} Detected
          </p>
        </div>
        <p className="text-body-sm text-red-600">
          VIN {vin} is affected. Repairs are FREE at all authorised Tata dealers.
        </p>
      </div>

      {recalls.map((r) => (
        <div key={r.recall_id} className="bg-surface-container rounded-xl p-3 space-y-2">
          <div className="flex items-center gap-2">
            <SeverityBadge severity={r.severity} />
            <p className="text-label-sm text-on-surface-variant font-mono">{r.model_id}</p>
          </div>
          <p className="text-body-sm text-on-surface">{r.issue}</p>
          {r.fix_window_days && (
            <p className="text-[11px] text-on-surface-variant">
              Fix within {r.fix_window_days} days.
              {r.announced_on && ` Announced: ${r.announced_on}`}
            </p>
          )}
        </div>
      ))}

      {repairSlot && (
        <div className="bg-surface-container rounded-xl p-3 text-body-sm space-y-1">
          <p className="font-semibold text-on-surface">Repair Appointment</p>
          <p className="text-on-surface-variant">Dealer: {repairSlot.dealer_id as string}</p>
          <p className="text-on-surface-variant">Slot: {repairSlot.slot as string}</p>
          <p className="text-emerald-600 text-[11px] font-semibold">Booked — Free of charge</p>
        </div>
      )}
    </div>
  );
}
