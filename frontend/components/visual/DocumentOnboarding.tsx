"use client";

/**
 * DocumentOnboarding — KYC steps progress tracker.
 * visual_hint: "document_onboarding"
 */

interface Props {
  data: Record<string, unknown>;
}

const DOC_STEPS = [
  { key: "aadhaar", label: "Aadhaar Card" },
  { key: "pan", label: "PAN Card" },
  { key: "address_proof", label: "Address Proof" },
  { key: "income_proof", label: "Income Proof" },
  { key: "photos", label: "Passport Photos (2×)" },
];

function StepRow({ label, status }: { label: string; status: "done" | "pending" | "skipped" }) {
  const icon = status === "done" ? "✓" : status === "skipped" ? "—" : "○";
  const cls =
    status === "done"
      ? "text-emerald-600"
      : status === "skipped"
      ? "text-on-surface-variant"
      : "text-on-surface-variant";

  return (
    <div className="flex items-center gap-3 py-2 border-b border-outline-variant last:border-0">
      <span className={`text-lg font-bold w-6 text-center ${cls}`}>{icon}</span>
      <span className={`text-body-sm ${status === "done" ? "text-on-surface font-medium" : "text-on-surface-variant"}`}>
        {label}
      </span>
      {status === "done" && (
        <span className="ml-auto text-[11px] text-emerald-600 font-semibold">Submitted</span>
      )}
      {status === "pending" && (
        <span className="ml-auto text-[11px] text-amber-600 font-semibold">Required</span>
      )}
    </div>
  );
}

export default function DocumentOnboarding({ data }: Props) {
  const kyc = (data.kyc_status as Record<string, unknown> | null) ?? {};
  const loan = (data.loan_application as Record<string, unknown> | null) ?? {};
  const rto = (data.rto_progress as Record<string, unknown> | null) ?? {};
  const pending = (data.docs_pending as string[]) ?? [];

  const kycDone = kyc.status === "submitted";

  return (
    <div className="space-y-3">
      <p className="font-heading text-title-sm text-on-surface">Document Onboarding</p>

      {/* KYC Steps */}
      <div className="bg-surface-container rounded-xl p-3">
        <p className="text-label-sm font-semibold text-on-surface-variant uppercase tracking-wide mb-2">
          KYC Documents
        </p>
        {DOC_STEPS.map((step) => (
          <StepRow
            key={step.key}
            label={step.label}
            status={kycDone && !pending.includes(step.key) ? "done" : "pending"}
          />
        ))}
      </div>

      {/* Loan Application */}
      {loan.draft_id != null && (
        <div className="bg-surface-container rounded-xl p-3 text-body-sm space-y-1">
          <p className="font-semibold text-on-surface">Loan Application</p>
          <p className="text-on-surface-variant">Draft ID: {String(loan.draft_id)}</p>
          <p className="text-on-surface-variant">
            EMI: ₹{(Number(loan.emi_inr) || 0).toLocaleString()}/month ({Number(loan.tenure_years)} years)
          </p>
          <p className="text-emerald-600 text-[11px] font-semibold">Submitted to Tata Capital</p>
        </div>
      )}

      {/* RTO */}
      {Array.isArray(rto.docs_required) && (
        <div className="bg-surface-container rounded-xl p-3 text-body-sm">
          <p className="font-semibold text-on-surface mb-1">RTO Registration</p>
          <p className="text-on-surface-variant">
            {(rto.docs_required as unknown[]).length} documents required.
            Dealer handles submission.
          </p>
          {rto.estimated_rto_fees_inr != null && (
            <p className="text-on-surface-variant">
              Est. fees: ₹{Number(rto.estimated_rto_fees_inr).toLocaleString()}
            </p>
          )}
        </div>
      )}
    </div>
  );
}
