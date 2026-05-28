"""Referral Concierge sub-agent."""

from __future__ import annotations

from typing import Type

from pydantic import BaseModel

from app.agents.base import BaseSubAgent
from app.agents.registry import register_sub_agent
from app.agents.referral_concierge.output_schema import ReferralStructured


class ReferralConciergeSubAgent(BaseSubAgent):
    """Manages referral codes, tracking, and reward redemption."""

    name = "referral_concierge"
    system_prompt_path = "referral_concierge/prompt.md"
    output_schema: Type[BaseModel] = ReferralStructured
    tools: list[str] = ["generate_referral_code", "record_referral", "redeem_referral_reward"]

    def _build_summary(self, structured: dict, entities: dict) -> str:
        code = structured.get("referral_code", "")
        link = structured.get("link_url", "")
        pending = structured.get("pending_referrals", 0)
        reward_per = structured.get("reward_per_referral_inr", 5_000)
        if code:
            msg = f"Your referral code is {code}. Share {link} with friends."
            if pending:
                msg += f" You have {pending} pending referral{'s' if pending != 1 else ''}."
            msg += f" Each successful referral earns both of you ₹{reward_per:,}."
            return msg
        return "Referral programme details retrieved."


register_sub_agent("referral_concierge", ReferralConciergeSubAgent(), metadata={
    "display_name": "Referral Concierge",
    "charter": "Generate referral links, track conversions, and claim rewards for friends who buy Tata.",
    "lifecycle_stage": "loyalist",
    "icon": "share",
})
