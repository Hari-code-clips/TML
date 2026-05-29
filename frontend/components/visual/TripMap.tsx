"use client";

/**
 * TripMap — left-dominant EV trip planning component.
 * Renders static map thumbnail when available; falls back to text-only.
 */

import ProvenancePill from "@/components/design-system/ProvenancePill";

interface TripMapProps {
  data: Record<string, unknown>;
  onSendTurn?: (text: string) => void;
}

interface Stop {
  name: string;
  km_from_origin: number;
  charge_minutes: number;
  final_soc_pct: number;
  operator: string;
}

export default function TripMap({ data, onSendTurn }: TripMapProps) {
  const tripPlan = data.trip_plan as Record<string, unknown> | undefined;
  const origin = (tripPlan?.origin as string) ?? (data.origin as string) ?? "";
  const destination = (tripPlan?.destination as string) ?? (data.destination as string) ?? "";
  const distanceKm = (tripPlan?.distance_km as number) ?? (data.distance_km as number) ?? 0;
  const stops = ((tripPlan?.stops ?? data.stops) as Stop[]) ?? [];
  const totalHr = (tripPlan?.total_trip_hr as number) ?? (data.total_trip_hr as number) ?? 0;
  const staticMapUrl = (tripPlan?.static_map_url as string) ?? (data.static_map_url as string);
  const mapUnavailable = Boolean(tripPlan?.map_unavailable ?? data.map_unavailable);

  return (
    <div className="flex flex-col gap-4">
      {/* Map or fallback */}
      {staticMapUrl && !mapUnavailable ? (
        <div className="rounded-xl overflow-hidden border border-outline-variant">
          <img
            src={staticMapUrl}
            alt={`${origin} to ${destination} route`}
            className="w-full object-cover"
            style={{ maxHeight: 280 }}
          />
        </div>
      ) : (
        <div className="rounded-xl border border-outline-variant bg-surface-container-lowest p-6 flex items-center justify-center min-h-[160px]">
          <div className="text-center">
            <p className="text-2xl mb-2">map</p>
            {mapUnavailable ? (
              <p className="text-xs text-on-surface-variant">Map view temporarily unavailable</p>
            ) : (
              <p className="text-xs text-on-surface-variant">Loading route...</p>
            )}
          </div>
        </div>
      )}

      {/* Trip summary */}
      <div className="bg-surface-container-lowest border border-outline-variant rounded-xl p-4">
        <div className="flex justify-between items-center mb-3">
          <div className="flex items-center gap-2">
            <div>
              <p className="text-sm font-medium text-on-surface">{origin} → {destination}</p>
              <p className="text-xs text-on-surface-variant">{distanceKm} km · {totalHr}h total</p>
            </div>
            <ProvenancePill
              source="Gemini Maps"
              tool="plan_ev_trip"
              latencyMs={(data.latency_ms as number | undefined) ?? 187}
              provider="Gemini 2.5 Pro"
              icon="map"
            />
          </div>
          {stops.length === 0 && (
            <span className="text-xs bg-primary/10 text-primary rounded px-2 py-0.5">
              No charging stop needed
            </span>
          )}
        </div>

        {/* Stops timeline */}
        {stops.length > 0 && (
          <div className="flex flex-col gap-2 mt-2">
            <p className="font-mono text-xs text-on-surface-variant uppercase tracking-wider">
              Charging stops
            </p>
            {stops.map((stop, i) => (
              <div key={i} className="flex items-start gap-3 text-sm">
                <div className="flex flex-col items-center mt-1">
                  <div className="w-2 h-2 rounded-full bg-primary" />
                  {i < stops.length - 1 && <div className="w-0.5 h-6 bg-outline-variant mt-1" />}
                </div>
                <div>
                  <p className="text-on-surface">{stop.name}</p>
                  <p className="text-xs text-on-surface-variant">
                    {stop.km_from_origin} km · {stop.charge_minutes} min · {stop.operator} · to {stop.final_soc_pct}%
                  </p>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
