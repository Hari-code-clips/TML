"""Upgrade Concierge sub-agent."""

from __future__ import annotations

from typing import Type

from pydantic import BaseModel

from app.agents.base import BaseSubAgent
from app.agents.registry import register_sub_agent
from app.agents.upgrade_concierge.output_schema import UpgradeStructured


class UpgradeConciergeSub(BaseSubAgent):
    """Suggests vehicle upgrades combining exchange value + loyalty discounts."""

    name = "upgrade_concierge"
    system_prompt_path = "upgrade_concierge/prompt.md"
    output_schema: Type[BaseModel] = UpgradeStructured
    tools: list[str] = ["get_upgrade_offer"]

    def _build_summary(self, structured: dict, entities: dict) -> str:
        current = structured.get("current_vehicle", "")
        upgrade = structured.get("recommended_upgrade", "")
        savings = structured.get("total_savings_inr", 0)
        effective = structured.get("effective_price_inr", 0)
        emi = structured.get("emi_estimate_inr", 0)

        if upgrade:
            return (
                f"Time to upgrade! Your {current} trades at ₹{structured.get('exchange_value_inr', 0):,}. "
                f"Recommended: {upgrade} at effective ₹{effective // 100_000:.1f}L "
                f"(saving ₹{savings:,} total). EMI from ₹{emi:,}/month."
            )
        return "Upgrade offer prepared — great savings available for loyal Tata customers!"


register_sub_agent("upgrade_concierge", UpgradeConciergeSub(), metadata={
    "display_name": "Upgrade Concierge",
    "charter": "Proactive upgrade offer for loyal owners — trade-in value + loyalty bonus + personalised new model.",
    "lifecycle_stage": "loyalist",
    "icon": "upgrade",
})
