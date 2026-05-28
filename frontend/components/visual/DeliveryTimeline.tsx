"use client";

/**
 * DeliveryTimeline — milestones with current stage highlight.
 * visual_hint: "delivery_timeline"
 */

interface Milestone {
  stage: string;
  status: "completed" | "in_progress" | "pending";
  eta?: string | null;
}

interface Props {
  data: Record<string, unknown>;
}

const STAGE_LABELS: Record<string, string> = {
  booking_confirmed: "Booking Confirmed",
  production_allocated: "Production Allocated",
  in_transit_to_dealer: "In Transit to Dealer",
  pre_delivery_inspection: "Pre-Delivery Inspection",
  rto_registration: "RTO Registration",
  insurance_binder: "Insurance Binder",
  accessories_fitment: "Accessories Fitment",
  ready_for_delivery: "Ready for Delivery",
  delivered: "Delivered",
};

function MilestoneRow({ milestone, isLast }: { milestone: Milestone; isLast: boolean }) {
  const label = STAGE_LABELS[milestone.stage] ?? milestone.stage.replace(/_/g, " ");
  const isActive = milestone.status === "in_progress";
  const isDone = milestone.status === "completed";

  return (
    <div className="flex gap-3">
      <div className="flex flex-col items-center">
        <div
          className={`w-4 h-4 rounded-full border-2 flex-shrink-0 mt-0.5 ${
            isDone
              ? "bg-primary border-primary"
              : isActive
              ? "bg-white border-primary ring-2 ring-primary/30"
              : "bg-surface-container border-outline"
          }`}
        />
        {!isLast && (
          <div
            className={`w-0.5 flex-1 min-h-[20px] ${isDone ? "bg-primary" : "bg-outline-variant"}`}
          />
        )}
      </div>
      <div className="pb-4">
        <p
          className={`text-body-sm font-medium ${
            isActive ? "text-primary" : isDone ? "text-on-surface" : "text-on-surface-variant"
          }`}
        >
          {label}
          {isActive && (
            <span className="ml-2 text-[10px] bg-primary/10 text-primary px-1.5 py-0.5 rounded-full font-semibold">
              IN PROGRESS
            </span>
          )}
        </p>
        {milestone.eta && (
          <p className="text-[11px] text-on-surface-variant mt-0.5">
            ETA: {new Date(milestone.eta).toLocaleDateString("en-IN", { day: "numeric", month: "short" })}
          </p>
        )}
      </div>
    </div>
  );
}

export default function DeliveryTimeline({ data }: Props) {
  const milestones = (data.milestones as Milestone[]) ?? [];
  const deliveryEta = data.delivery_eta as string | null;
  const currentStage = data.current_stage as string | null;

  return (
    <div className="space-y-3">
      <p className="font-heading text-title-sm text-on-surface">Delivery Progress</p>

      {deliveryEta && (
        <div className="bg-primary/5 border border-primary/20 rounded-xl p-3">
          <p className="text-label-sm text-on-surface-variant">Estimated Delivery</p>
          <p className="font-bold text-primary text-lg">
            {new Date(deliveryEta).toLocaleDateString("en-IN", {
              weekday: "short",
              day: "numeric",
              month: "long",
            })}
          </p>
        </div>
      )}

      <div className="bg-surface-container rounded-xl p-4">
        {milestones.map((m, idx) => (
          <MilestoneRow key={m.stage} milestone={m} isLast={idx === milestones.length - 1} />
        ))}
        {!milestones.length && (
          <p className="text-body-sm text-on-surface-variant">
            Delivery tracking will appear here once your booking is confirmed.
          </p>
        )}
      </div>
    </div>
  );
}
