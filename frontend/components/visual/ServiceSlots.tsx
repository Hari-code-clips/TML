"use client";

/**
 * ServiceSlots — bookable service appointments at certified Tata centres.
 *
 * Data shape (from get_service_slots adapter):
 *   {
 *     city, model_id,
 *     slots: [{
 *       center_id, center_name, slot_iso, duration_min,
 *       service_type, price_estimate_inr,
 *     }]
 *   }
 */

import { cn } from "@/lib/cn";
import ProvenancePill from "@/components/design-system/ProvenancePill";

interface Slot {
  center_id: string;
  center_name: string;
  slot_iso: string;
  duration_min: number;
  service_type: string;
  price_estimate_inr: number;
}

interface ServiceSlotsProps {
  data: Record<string, unknown>;
  onSendTurn?: (text: string) => void;
}

function fmtINR(n: number) {
  return `₹${n.toLocaleString("en-IN")}`;
}

function fmtSlot(iso: string): { date: string; time: string } {
  const d = new Date(iso);
  return {
    date: d.toLocaleDateString("en-IN", { weekday: "short", day: "numeric", month: "short" }),
    time: d.toLocaleTimeString("en-IN", { hour: "2-digit", minute: "2-digit" }),
  };
}

export default function ServiceSlots({ data, onSendTurn }: ServiceSlotsProps) {
  const slots = (data.slots as Slot[]) ?? [];
  const city = (data.city as string | undefined) ?? "your city";

  if (slots.length === 0) {
    return (
      <div className="bg-surface-container-lowest border border-outline-variant rounded-xl p-6">
        <p className="text-on-surface-variant text-sm">No service slots available in {city}.</p>
      </div>
    );
  }

  return (
    <div
      className="bg-surface-container-lowest border border-outline-variant rounded-xl overflow-hidden"
      data-testid="service-slots"
    >
      <div className="flex items-center justify-between px-unit-md py-unit-sm border-b border-outline-variant">
        <p className="font-mono text-label-mono text-on-surface-variant uppercase tracking-widest">
          Service slots · {city} · next 7 days
        </p>
        <ProvenancePill
          source="Dealer DMS"
          tool="get_service_slots"
          latencyMs={(data.latency_ms as number | undefined) ?? 156}
          provider="Gemini 2.5 Pro"
          icon="event_available"
        />
      </div>

      <ul className="divide-y divide-outline-variant/30">
        {slots.map((s) => {
          const t = fmtSlot(s.slot_iso);
          return (
            <li
              key={`${s.center_id}-${s.slot_iso}`}
              className="px-unit-md py-unit-sm flex items-center gap-unit-md"
              data-testid={`slot-${s.center_id}-${s.slot_iso}`}
            >
              {/* Date+time */}
              <div className="text-center w-20 flex-shrink-0">
                <p className="font-mono text-[10px] text-on-surface-variant uppercase tracking-widest">
                  {t.date}
                </p>
                <p className="font-display font-bold text-on-surface text-body-md">{t.time}</p>
              </div>

              {/* Body */}
              <div className="flex-1 min-w-0">
                <p className="font-display text-on-surface text-body-md truncate">
                  {s.service_type}
                </p>
                <p className="font-mono text-[10px] text-on-surface-variant truncate">
                  {s.center_name} · {s.duration_min} min
                </p>
              </div>

              {/* Price + book */}
              <div className="flex items-center gap-unit-sm flex-shrink-0">
                <span className="font-mono text-body-sm text-primary">
                  {fmtINR(s.price_estimate_inr)}
                </span>
                {onSendTurn && (
                  <button
                    onClick={() =>
                      onSendTurn(
                        `Book the ${s.service_type} slot on ${t.date} at ${t.time} at ${s.center_name}`,
                      )
                    }
                    className={cn(
                      "font-mono text-[10px] uppercase tracking-widest rounded-full px-unit-md py-[3px]",
                      "border border-primary/50 text-primary hover:bg-primary/10",
                    )}
                    data-testid={`book-slot-${s.center_id}-${s.slot_iso}`}
                  >
                    Book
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
