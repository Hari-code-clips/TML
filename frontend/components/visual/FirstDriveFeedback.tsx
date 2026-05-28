"use client";

/**
 * FirstDriveFeedback — NPS display + first drive summary.
 * visual_hint: "first_drive_feedback"
 */

interface Props {
  data: Record<string, unknown>;
}

function NpsGauge({ nps }: { nps: number }) {
  const pct = (nps / 10) * 100;
  const color = nps >= 9 ? "bg-emerald-500" : nps >= 7 ? "bg-amber-400" : "bg-red-500";
  const label = nps >= 9 ? "Promoter" : nps >= 7 ? "Passive" : "Detractor";
  const labelColor = nps >= 9 ? "text-emerald-600" : nps >= 7 ? "text-amber-600" : "text-red-600";

  return (
    <div className="space-y-2">
      <div className="flex justify-between items-baseline">
        <span className="text-3xl font-bold text-on-surface">{nps}</span>
        <span className={`text-label-sm font-semibold ${labelColor}`}>{label}</span>
      </div>
      <div className="w-full bg-surface-container rounded-full h-2">
        <div className={`${color} h-2 rounded-full transition-all duration-700`} style={{ width: `${pct}%` }} />
      </div>
      <div className="flex justify-between text-[11px] text-on-surface-variant">
        <span>0 — Detractor</span>
        <span>10 — Promoter</span>
      </div>
    </div>
  );
}

export default function FirstDriveFeedback({ data }: Props) {
  const nps = data.nps as number | null;
  const captured = data.feedback_captured as boolean;
  const comments = data.comments as string | null;
  const category = data.nps_category as string | null;
  const escalation = data.escalation_needed as boolean;
  const referralSuggested = data.referral_suggested as boolean;

  if (!captured) {
    return (
      <div className="p-4 rounded-xl bg-surface-container border border-outline-variant">
        <p className="text-body-sm text-on-surface">
          How was your first drive? Share your experience (0-10) and we&apos;ll record your feedback.
        </p>
      </div>
    );
  }

  return (
    <div className="space-y-3">
      <p className="font-heading text-title-sm text-on-surface">First Drive Feedback</p>

      <div className="bg-surface-container rounded-xl p-4">
        {nps !== null && <NpsGauge nps={nps} />}
      </div>

      {comments && (
        <div className="bg-surface-container rounded-xl p-3">
          <p className="text-label-sm text-on-surface-variant mb-1">Your Comments</p>
          <p className="text-body-sm text-on-surface italic">&ldquo;{comments}&rdquo;</p>
        </div>
      )}

      {escalation && (
        <div className="bg-red-50 border border-red-200 rounded-xl p-3 text-body-sm text-red-700">
          Our customer relations team will follow up within 24 hours to address your concerns.
        </div>
      )}

      {referralSuggested && (
        <div className="bg-emerald-50 border border-emerald-200 rounded-xl p-3 text-body-sm text-emerald-700">
          Love your new Tata? Refer a friend and both of you earn ₹5,000!
        </div>
      )}

      <p className="text-[11px] text-on-surface-variant">
        Thank you for your feedback. It helps us improve every Tata experience.
      </p>
    </div>
  );
}
