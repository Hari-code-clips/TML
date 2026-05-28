"use client";

/**
 * AccidentFnol — accident incident form + tow + police contacts.
 * visual_hint: "accident_fnol"
 */

interface Props {
  data: Record<string, unknown>;
}

function HelplineRow({ label, number, primary }: { label: string; number: string; primary?: boolean }) {
  return (
    <div className={`flex items-center justify-between p-2 rounded-lg ${primary ? "bg-red-50 border border-red-200" : "bg-surface-container"}`}>
      <span className={`text-body-sm font-medium ${primary ? "text-red-700" : "text-on-surface"}`}>{label}</span>
      <a
        href={`tel:${number.replace(/\s/g, "")}`}
        className={`font-mono text-sm font-bold ${primary ? "text-red-700" : "text-primary"}`}
      >
        {number}
      </a>
    </div>
  );
}

export default function AccidentFnol({ data }: Props) {
  const incidentId = data.incident_id as string | null;
  const fnol = (data.fnol as Record<string, unknown> | null) ?? {};
  const tow = (data.tow as Record<string, unknown> | null) ?? {};
  const police = (data.police_contacts as Record<string, unknown> | null) ?? {};
  const rsa = typeof data.rsa_helpline === "string" ? data.rsa_helpline : "1800 209 8282";
  const aig = typeof data.aig_claims === "string" ? data.aig_claims : "1800 266 7780";

  return (
    <div className="space-y-3">
      <p className="font-heading text-title-sm text-on-surface">Accident Assistance</p>

      {/* Emergency helplines always shown first */}
      <div className="space-y-2">
        <HelplineRow label="Emergency (Police + Ambulance)" number="112" primary />
        <HelplineRow label="Tata RSA" number={rsa} />
        <HelplineRow label="Tata AIG Claims" number={aig} />
        {typeof police.police === "string" && <HelplineRow label="Local Police" number={police.police} />}
        {typeof police.ambulance === "string" && <HelplineRow label="Ambulance" number={police.ambulance} />}
      </div>

      {/* FNOL status */}
      {fnol.incident_id != null && (
        <div className="bg-surface-container rounded-xl p-3 text-body-sm space-y-1">
          <p className="font-semibold text-on-surface">Insurance Claim Filed</p>
          <p className="text-on-surface-variant">Claim Ref: {String(fnol.claim_ref ?? "")}</p>
          <p className="text-on-surface-variant">Incident ID: {String(fnol.incident_id)}</p>
          <p className="text-emerald-600 text-[11px] font-semibold">
            Surveyor contacts you within {Number(fnol.survey_eta_hours ?? 24)}h
          </p>
        </div>
      )}

      {/* Tow status */}
      {tow.tow_id != null && (
        <div className="bg-surface-container rounded-xl p-3 text-body-sm space-y-1">
          <p className="font-semibold text-on-surface">Tow Truck Dispatched</p>
          <p className="text-on-surface-variant">ETA: {Number(tow.eta_minutes ?? 0)} minutes</p>
          <p className="text-on-surface-variant">{String(tow.operator ?? "")}</p>
        </div>
      )}

      <p className="text-[11px] text-on-surface-variant">
        Remain calm. Your safety is the priority. Keep the vehicle at the incident location if possible.
      </p>
    </div>
  );
}
