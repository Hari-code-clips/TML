"use client";

/**
 * LifecycleMilestone — life event recorded + vehicle recommendations.
 * visual_hint: "lifecycle_milestone"
 */

interface VehicleRec {
  model_id: string;
  display_name: string;
  reason: string;
}

interface Props {
  data: Record<string, unknown>;
}

const EVENT_EMOJIS: Record<string, string> = {
  new_baby: "👶",
  school_age: "🎒",
  teen_driver: "🚗",
  aging_parent: "🏡",
  career_relocation: "📦",
  outdoor_hobby: "🏕️",
  home_purchase: "🏠",
};

export default function LifecycleMilestone({ data }: Props) {
  const events = (data.recorded_events as Record<string, unknown>[]) ?? [];
  const recs = (data.recommendations as VehicleRec[]) ?? [];
  const eventType = data.life_event_type as string | null;
  const message = data.message as string | null;

  const emoji = eventType ? (EVENT_EMOJIS[eventType] ?? "🎯") : "🎯";

  return (
    <div className="space-y-3">
      <p className="font-heading text-title-sm text-on-surface">Life Stage Update</p>

      {/* Event confirmation */}
      {events.length > 0 && (
        <div className="bg-surface-container rounded-xl p-4 flex items-center gap-3">
          <span className="text-3xl">{emoji}</span>
          <div>
            <p className="font-semibold text-on-surface">
              {eventType?.replace(/_/g, " ").replace(/\b\w/g, (c) => c.toUpperCase()) ?? "Life Event"}
            </p>
            <p className="text-body-sm text-on-surface-variant">Recorded in your profile</p>
          </div>
        </div>
      )}

      {message && (
        <p className="text-body-sm text-on-surface-variant">{message}</p>
      )}

      {/* Vehicle recommendations */}
      {recs.length > 0 && (
        <div className="space-y-2">
          <p className="text-label-sm font-semibold text-on-surface-variant uppercase tracking-wide">
            Recommended for Your Life Stage
          </p>
          {recs.map((rec) => (
            <div key={rec.model_id} className="bg-surface-container rounded-xl p-3 space-y-1">
              <p className="font-semibold text-on-surface">{rec.display_name}</p>
              <p className="text-body-sm text-on-surface-variant">{rec.reason}</p>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
