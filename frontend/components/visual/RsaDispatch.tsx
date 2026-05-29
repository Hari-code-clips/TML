"use client";

/**
 * RsaDispatch — Roadside Assistance dispatch card.
 * Always shows helpline 1800 209 8282.
 * Visual hint: "rsa_dispatch"
 */

import { cn } from "@/lib/cn";
import ProvenancePill from "@/components/design-system/ProvenancePill";

interface RsaDispatchProps {
  data: Record<string, unknown>;
  onSendTurn?: (text: string) => void;
}

export default function RsaDispatch({ data, onSendTurn }: RsaDispatchProps) {
  const van = data.nearest_van as Record<string, unknown> | undefined;
  const dispatch = data.dispatch as Record<string, unknown> | undefined;
  const helpline = (data.helpline as string) ?? "1800 209 8282";
  const locationConfirmed = data.location_confirmed as string | undefined;

  return (
    <div className="flex flex-col gap-3">
      {/* Helpline — always visible */}
      <div className="bg-tertiary/5 border border-tertiary/30 rounded-xl p-4 flex items-center justify-between">
        <div>
          <p className="font-mono text-xs text-on-surface-variant uppercase tracking-wider">
            Tata RSA Helpline (24x7)
          </p>
          <p className="font-display text-2xl text-tertiary font-bold tracking-wide">
            {helpline}
          </p>
        </div>
        <a
          href={`tel:${helpline.replace(/\s/g, "")}`}
          className="rounded-full bg-tertiary text-white px-4 py-2 text-sm font-medium"
        >
          Call now
        </a>
      </div>

      {/* Location */}
      {locationConfirmed && (
        <div className="bg-surface-container-lowest border border-outline-variant rounded-xl p-4">
          <p className="font-mono text-xs text-on-surface-variant uppercase tracking-wider mb-1">
            Your location
          </p>
          <p className="text-sm text-on-surface">{locationConfirmed}</p>
        </div>
      )}

      {/* Van details */}
      {van && (
        <div className="bg-surface-container-lowest border border-outline-variant rounded-xl p-4">
          <div className="flex justify-between items-start">
            <div>
              <p className="font-mono text-xs text-on-surface-variant uppercase tracking-wider mb-1">
                Nearest Service Van
              </p>
              <p className="text-sm font-medium text-on-surface">
                Van {van.van_id as string}
              </p>
              <p className="text-xs text-on-surface-variant">
                Technician: {van.technician_name as string}
              </p>
            </div>
            <div className="text-right">
              <p className="font-display text-2xl text-primary font-bold">
                {van.eta_minutes as number} min
              </p>
              <p className="text-xs text-on-surface-variant flex items-center justify-end gap-2">
                <span>{van.distance_km as number} km away</span>
                <ProvenancePill
                  source="iRA Telemetry"
                  tool="get_nearest_rsa_van"
                  latencyMs={(data.latency_ms as number | undefined) ?? 41}
                  provider="Gemini 2.5 Pro"
                  icon="my_location"
                />
              </p>
            </div>
          </div>
        </div>
      )}

      {/* Dispatch confirmation */}
      {dispatch ? (
        <div className="bg-primary/5 border border-primary/30 rounded-xl p-4">
          {/* Plus Priority badge */}
          {Boolean(dispatch.plus_badge ?? data.priority_dispatch) && (
            <div className="flex items-center gap-2 mb-2">
              <span
                className="font-mono text-[9px] uppercase tracking-widest bg-primary text-on-primary px-2 py-0.5 rounded-full"
                data-testid="rsa-plus-priority-badge"
              >
                {String(dispatch.plus_badge ?? "PLUS PRIORITY")}
              </span>
              {dispatch.plus_tier != null && (
                <span className="font-mono text-[9px] text-primary uppercase tracking-widest">
                  {String(dispatch.plus_tier).toUpperCase()} MEMBER
                </span>
              )}
            </div>
          )}
          <p className="font-mono text-xs text-on-surface-variant uppercase tracking-wider mb-1">
            Dispatch confirmed
          </p>
          <p className="text-sm font-medium text-on-surface">
            ID: {dispatch.dispatch_id as string}
          </p>
          <p className="text-xs text-on-surface-variant mt-1">
            Reversible within 10 minutes of dispatch.
          </p>
        </div>
      ) : (
        onSendTurn && van && (
          <button
            onClick={() => onSendTurn("Yes, please dispatch the RSA van")}
            className="w-full rounded-xl bg-primary text-on-primary py-3 font-medium text-sm"
          >
            Confirm dispatch
          </button>
        )
      )}
    </div>
  );
}
