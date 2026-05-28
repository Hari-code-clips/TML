"use client";

/**
 * UpgradeOffer — side-by-side current vs recommended + savings.
 * visual_hint: "upgrade_offer"
 */

interface Props {
  data: Record<string, unknown>;
}

function VehicleCell({ label, modelId, role }: { label: string; modelId: string; role: "current" | "upgrade" }) {
  const displayName = modelId
    .replace("_ice", " ICE")
    .replace("_ev", " EV")
    .replace(/\b\w/g, (c) => c.toUpperCase());
  const isUpgrade = role === "upgrade";

  return (
    <div className={`flex-1 rounded-xl p-3 text-center space-y-1 ${isUpgrade ? "bg-primary/10 border border-primary/30" : "bg-surface-container"}`}>
      <p className={`text-[11px] font-semibold uppercase tracking-wide ${isUpgrade ? "text-primary" : "text-on-surface-variant"}`}>
        {label}
      </p>
      <p className={`font-bold text-body-sm ${isUpgrade ? "text-primary" : "text-on-surface"}`}>
        {displayName}
      </p>
    </div>
  );
}

export default function UpgradeOffer({ data }: Props) {
  const current = (data.current_vehicle as string) ?? "";
  const upgrade = (data.recommended_upgrade as string) ?? "";
  const exchange = (data.exchange_value_inr as number) ?? 0;
  const loyalty = (data.loyalty_discount_inr as number) ?? 0;
  const newPrice = (data.new_vehicle_price_inr as number) ?? 0;
  const effective = (data.effective_price_inr as number) ?? 0;
  const savings = (data.total_savings_inr as number) ?? 0;
  const emi = (data.emi_estimate_inr as number) ?? 0;
  const validDays = (data.offer_valid_days as number) ?? 30;

  const fmt = (n: number) => `₹${(n / 100_000).toFixed(1)}L`;

  return (
    <div className="space-y-3">
      <p className="font-heading text-title-sm text-on-surface">Upgrade Offer</p>

      {/* Side-by-side comparison */}
      <div className="flex gap-2">
        <VehicleCell label="Current" modelId={current} role="current" />
        <div className="flex items-center text-on-surface-variant text-xl">→</div>
        <VehicleCell label="Upgrade" modelId={upgrade} role="upgrade" />
      </div>

      {/* Savings breakdown */}
      <div className="bg-surface-container rounded-xl p-4 space-y-2">
        <div className="flex justify-between text-body-sm">
          <span className="text-on-surface-variant">New vehicle</span>
          <span className="text-on-surface">{fmt(newPrice)}</span>
        </div>
        <div className="flex justify-between text-body-sm text-emerald-600">
          <span>Exchange value</span>
          <span>- {fmt(exchange)}</span>
        </div>
        <div className="flex justify-between text-body-sm text-emerald-600">
          <span>Loyalty discount</span>
          <span>- {fmt(loyalty)}</span>
        </div>
        <div className="border-t border-outline-variant pt-2 flex justify-between">
          <span className="font-semibold text-on-surface">You pay</span>
          <span className="font-bold text-primary text-lg">{fmt(effective)}</span>
        </div>
        <div className="flex justify-between text-body-sm text-emerald-600 font-semibold">
          <span>Total savings</span>
          <span>{fmt(savings)}</span>
        </div>
      </div>

      {emi > 0 && (
        <div className="bg-surface-container rounded-xl p-3 text-center">
          <p className="text-body-sm text-on-surface-variant">EMI from</p>
          <p className="font-bold text-primary text-xl">₹{emi.toLocaleString()}/month</p>
          <p className="text-[11px] text-on-surface-variant">5-year term via Tata Capital</p>
        </div>
      )}

      <p className="text-[11px] text-on-surface-variant">
        Offer valid for {validDays} days. Subject to physical vehicle evaluation.
      </p>
    </div>
  );
}
