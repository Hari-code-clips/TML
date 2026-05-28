"use client";

/**
 * WarrantyStatus — days remaining + AMC offer.
 * visual_hint: "warranty_status"
 */

interface Props {
  data: Record<string, unknown>;
}

export default function WarrantyStatus({ data }: Props) {
  const vin = data.vin as string;
  const warrantyUntil = data.warranty_until as string | null;
  const daysRemaining = (data.days_remaining as number) ?? 0;
  const status = (data.status as string) ?? "active";
  const amcQuote = (data.amc_quote as Record<string, unknown> | null) ?? {};

  const isExpired = status === "expired";
  const isExpiring = !isExpired && daysRemaining <= 90;

  const statusColor = isExpired
    ? "text-red-600"
    : isExpiring
    ? "text-amber-600"
    : "text-emerald-600";

  const pct = Math.min(100, Math.max(0, (daysRemaining / (3 * 365)) * 100));

  return (
    <div className="space-y-3">
      <p className="font-heading text-title-sm text-on-surface">Warranty Status</p>

      <div className="bg-surface-container rounded-xl p-4 space-y-3">
        {/* Status */}
        <div className="flex items-center justify-between">
          <div>
            <p className="text-body-sm text-on-surface-variant">Status</p>
            <p className={`font-bold text-lg capitalize ${statusColor}`}>{status}</p>
          </div>
          <div className="text-right">
            <p className="text-body-sm text-on-surface-variant">Expires</p>
            <p className="font-medium text-on-surface">
              {warrantyUntil
                ? new Date(warrantyUntil).toLocaleDateString("en-IN", { day: "numeric", month: "short", year: "numeric" })
                : "—"}
            </p>
          </div>
        </div>

        {/* Progress bar */}
        {!isExpired && (
          <div>
            <div className="w-full bg-outline-variant rounded-full h-2">
              <div
                className={`h-2 rounded-full transition-all duration-700 ${isExpiring ? "bg-amber-400" : "bg-emerald-500"}`}
                style={{ width: `${pct}%` }}
              />
            </div>
            <p className="text-[11px] text-on-surface-variant mt-1">
              {daysRemaining} days remaining
            </p>
          </div>
        )}
      </div>

      {/* AMC Quote */}
      {amcQuote.price_inr != null && (
        <div className="bg-primary/5 border border-primary/20 rounded-xl p-4 space-y-2">
          <p className="font-semibold text-on-surface">Extend with AMC</p>
          <p className="text-body-sm text-on-surface-variant">{String(amcQuote.coverage ?? "")}</p>
          <div className="flex items-baseline gap-2">
            <p className="text-primary font-bold text-xl">
              ₹{Number(amcQuote.price_inr).toLocaleString()}
            </p>
            <p className="text-on-surface-variant text-body-sm">
              for {Number(amcQuote.amc_duration_years)} year{Number(amcQuote.amc_duration_years) !== 1 ? "s" : ""}
            </p>
          </div>
        </div>
      )}
    </div>
  );
}
