"""Referral Concierge output schema."""

from __future__ import annotations

from typing import Literal

from pydantic import BaseModel


class ReferralStructured(BaseModel):
    referral_code: str = ""
    link_url: str = ""
    whatsapp_share: str = ""
    pending_referrals: int = 0
    rewards_earned_inr: int = 0
    reward_per_referral_inr: int = 5_000
    visual_hint: Literal["referral_link"] = "referral_link"
