"use client";

/**
 * HomeChargerInstall — Tata Power EZ home charger survey slot + quote.
 * visual_hint: "home_charger_install"
 */

interface Props {
  data: Record<string, unknown>;
}

export default function HomeChargerInstall({ data }: Props) {
  const survey = (data.survey_slot as Record<string, unknown> | null) ?? {};
  const quote = (data.quote as Record<string, unknown> | null) ?? {};
  const status = data.install_status as string;
  const subsidyNote = data.subsidy_note as string | null;

  const charger = (quote.recommended_charger as Record<string, unknown> | null) ?? {};

  return (
    <div className="space-y-3">
      <p className="font-heading text-title-sm text-on-surface">Home Charger Installation</p>

      {/* Survey slot */}
      {survey.survey_id != null && (
        <div className="bg-surface-container rounded-xl p-3 space-y-1">
          <p className="text-label-sm font-semibold text-on-surface-variant uppercase tracking-wide">
            Site Survey
          </p>
          <p className="text-body-sm text-on-surface font-medium">
            {String(survey.slot ?? "")}
          </p>
          <p className="text-body-sm text-on-surface-variant">{String(survey.address ?? "")}</p>
          <p className="text-[11px] text-emerald-600 font-semibold">Confirmed</p>
        </div>
      )}

      {/* Quote */}
      {charger.model != null && (
        <div className="bg-primary/5 border border-primary/20 rounded-xl p-4 space-y-2">
          <p className="font-semibold text-on-surface">{String(charger.model)}</p>
          <div className="flex justify-between text-body-sm">
            <span className="text-on-surface-variant">Power</span>
            <span className="text-on-surface font-medium">{Number(charger.kw)} kW</span>
          </div>
          <div className="flex justify-between text-body-sm">
            <span className="text-on-surface-variant">Charge time</span>
            <span className="text-on-surface font-medium">~{Number(charger.charge_time_hours)}h</span>
          </div>
          <div className="flex justify-between text-body-sm">
            <span className="text-on-surface-variant">All-in price</span>
            <span className="text-primary font-bold text-lg">
              ₹{(Number(charger.total_inr) || 0).toLocaleString()}
            </span>
          </div>
        </div>
      )}

      {/* Subsidy */}
      {subsidyNote && (
        <div className="bg-emerald-50 border border-emerald-200 rounded-xl p-3 text-body-sm text-emerald-700">
          {subsidyNote}
        </div>
      )}

      <p className="text-body-sm text-on-surface-variant">
        3-year warranty · Pan-India Tata Power EZ service network
      </p>
    </div>
  );
}
