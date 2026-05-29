"use client";

/**
 * ChargerList — EV charging stations near a point.
 *
 * Data shape (from get_charging_stations adapter):
 *   {
 *     stations: [{
 *       id, name, operator, lat, lng, distance_km, kw,
 *       available_slots, price_per_kwh_inr, address
 *     }]
 *   }
 */

import { cn } from "@/lib/cn";
import ProvenancePill from "@/components/design-system/ProvenancePill";

interface Station {
  id: string;
  name: string;
  operator: string;
  distance_km: number;
  kw: number;
  available_slots: number;
  price_per_kwh_inr: number;
  address?: string;
  lat?: number;
  lng?: number;
}

interface ChargerListProps {
  data: Record<string, unknown>;
  onSendTurn?: (text: string) => void;
}

export default function ChargerList({ data, onSendTurn }: ChargerListProps) {
  const stations = (data.stations as Station[]) ?? [];

  if (stations.length === 0) {
    return (
      <div className="bg-surface-container-lowest border border-outline-variant rounded-xl p-6">
        <p className="text-on-surface-variant text-sm">No chargers found within range.</p>
      </div>
    );
  }

  return (
    <div
      className="bg-surface-container-lowest border border-outline-variant rounded-xl overflow-hidden"
      data-testid="charger-list"
    >
      <div className="flex items-center justify-between px-unit-md py-unit-sm border-b border-outline-variant">
        <p className="font-mono text-label-mono text-on-surface-variant uppercase tracking-widest">
          Chargers nearby · {stations.length} stations
        </p>
        <ProvenancePill
          source="Tata Power EZ"
          tool="get_charging_stations"
          latencyMs={(data.latency_ms as number | undefined) ?? 168}
          provider="Gemini 2.5 Pro"
          icon="ev_station"
        />
      </div>

      <ul className="divide-y divide-outline-variant/30 max-h-[420px] overflow-y-auto">
        {stations.map((s) => {
          const slotsLow = s.available_slots <= 0;
          const slotsMid = s.available_slots > 0 && s.available_slots <= 1;
          return (
            <li
              key={s.id}
              className="px-unit-md py-unit-sm flex items-center justify-between gap-unit-md hover:bg-surface-container/40 transition-colors"
              data-testid={`charger-${s.id}`}
            >
              <div className="flex items-center gap-unit-sm min-w-0">
                <span
                  className={cn(
                    "material-symbols-outlined text-[20px] flex-shrink-0",
                    s.kw >= 50 ? "text-primary" : "text-on-surface-variant",
                  )}
                  aria-hidden="true"
                >
                  ev_station
                </span>
                <div className="min-w-0">
                  <p className="font-display text-on-surface text-body-md truncate">
                    {s.name}
                  </p>
                  <p className="font-mono text-[10px] text-on-surface-variant truncate">
                    {s.operator} · {s.distance_km.toFixed(2)} km · {s.address ?? ""}
                  </p>
                </div>
              </div>
              <div className="flex items-center gap-unit-sm flex-shrink-0">
                <div className="text-right">
                  <p className="font-mono text-body-md text-on-surface">
                    {s.kw}
                    <span className="text-[10px] text-on-surface-variant ml-0.5">kW</span>
                  </p>
                  <p className="font-mono text-[10px] text-on-surface-variant">
                    ₹{s.price_per_kwh_inr}/kWh
                  </p>
                </div>
                <span
                  className={cn(
                    "font-mono text-[9px] uppercase tracking-widest px-1.5 py-[1px] rounded",
                    slotsLow
                      ? "bg-error/15 text-error"
                      : slotsMid
                        ? "bg-status-warning/15 text-status-warning"
                        : "bg-status-success/15 text-status-success",
                  )}
                  title={`${s.available_slots} slots free`}
                >
                  {slotsLow ? "FULL" : `${s.available_slots} FREE`}
                </span>
                {onSendTurn && !slotsLow && (
                  <button
                    onClick={() =>
                      onSendTurn(`Reserve a slot at ${s.name} (${s.id})`)
                    }
                    className="font-mono text-[10px] uppercase tracking-widest border border-primary/50 text-primary rounded-full px-unit-md py-[3px] hover:bg-primary/10"
                  >
                    Reserve
                  </button>
                )}
              </div>
            </li>
          );
        })}
      </ul>
    </div>
  );
}
