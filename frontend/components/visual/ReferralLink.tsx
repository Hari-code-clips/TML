"use client";

/**
 * ReferralLink — copy-to-clipboard link + funnel summary.
 * visual_hint: "referral_link"
 */

import { useState } from "react";

interface Props {
  data: Record<string, unknown>;
}

export default function ReferralLink({ data }: Props) {
  const code = data.referral_code as string;
  const link = data.link_url as string;
  const whatsapp = data.whatsapp_share as string;
  const pending = (data.pending_referrals as number) ?? 0;
  const earned = (data.rewards_earned_inr as number) ?? 0;
  const rewardPer = (data.reward_per_referral_inr as number) ?? 5_000;

  const [copied, setCopied] = useState(false);

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(link);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      // fallback — ignore
    }
  };

  return (
    <div className="space-y-3">
      <p className="font-heading text-title-sm text-on-surface">Referral Programme</p>

      {/* Referral code */}
      <div className="bg-primary/5 border border-primary/30 rounded-xl p-4 space-y-2">
        <p className="text-label-sm text-on-surface-variant">Your Referral Code</p>
        <p className="font-mono text-2xl font-bold text-primary tracking-widest">{code}</p>
        <p className="text-body-sm text-on-surface-variant break-all">{link}</p>

        <div className="flex gap-2 flex-wrap">
          <button
            onClick={handleCopy}
            className="text-body-sm px-3 py-1.5 bg-primary text-on-primary rounded-lg font-semibold transition-all"
          >
            {copied ? "Copied!" : "Copy Link"}
          </button>
          {whatsapp && (
            <a
              href={whatsapp}
              target="_blank"
              rel="noopener noreferrer"
              className="text-body-sm px-3 py-1.5 bg-emerald-500 text-white rounded-lg font-semibold"
            >
              Share on WhatsApp
            </a>
          )}
        </div>
      </div>

      {/* Stats */}
      <div className="grid grid-cols-2 gap-3">
        <div className="bg-surface-container rounded-xl p-3 text-center">
          <p className="text-2xl font-bold text-on-surface">{pending}</p>
          <p className="text-[11px] text-on-surface-variant">Pending Referrals</p>
        </div>
        <div className="bg-surface-container rounded-xl p-3 text-center">
          <p className="text-2xl font-bold text-primary">₹{earned.toLocaleString()}</p>
          <p className="text-[11px] text-on-surface-variant">Rewards Earned</p>
        </div>
      </div>

      <p className="text-body-sm text-on-surface-variant">
        You and your friend each earn ₹{rewardPer.toLocaleString()} when they test drive.
        Credited as Tata Neu coins within 7 days.
      </p>
    </div>
  );
}
