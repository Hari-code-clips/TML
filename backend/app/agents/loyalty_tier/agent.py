"""Loyalty Tier Manager sub-agent."""

from __future__ import annotations

from typing import Type

from pydantic import BaseModel

from app.agents.base import BaseSubAgent
from app.agents.registry import register_sub_agent
from app.agents.loyalty_tier.output_schema import LoyaltyStructured


class LoyaltyTierSubAgent(BaseSubAgent):
    """Manages Bronze/Silver/Gold/Platinum tiers via Tata Neu integration."""

    name = "loyalty_tier"
    system_prompt_path = "loyalty_tier/prompt.md"
    output_schema: Type[BaseModel] = LoyaltyStructured
    tools: list[str] = ["get_loyalty_status", "record_loyalty_event"]

    def _build_summary(self, structured: dict, entities: dict) -> str:
        tier = structured.get("tier", "bronze").capitalize()
        points = structured.get("points", 0)
        next_at = structured.get("next_tier_at")
        to_next = structured.get("points_to_next_tier", 0)
        if next_at:
            return (
                f"You're at {tier} tier with {points:,} Tata Neu points. "
                f"Earn {to_next:,} more points to reach {_next_tier(tier)}."
            )
        return f"Congratulations! You're at the highest Platinum tier with {points:,} points."


def _next_tier(current: str) -> str:
    tiers = {"Bronze": "Silver", "Silver": "Gold", "Gold": "Platinum"}
    return tiers.get(current, "the next level")


register_sub_agent("loyalty_tier", LoyaltyTierSubAgent(), metadata={
    "display_name": "Loyalty Tier",
    "charter": "Check NeuCoins balance, tier status, upgrade rewards, and redeem Tata Neu points.",
    "lifecycle_stage": "loyalist",
    "icon": "workspace_premium",
})
