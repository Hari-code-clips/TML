"""Concierge Plus sub-agent — membership tier selection and management."""

from __future__ import annotations

from typing import Type

from pydantic import BaseModel

from app.agents.base import BaseSubAgent
from app.agents.registry import register_sub_agent
from app.agents.concierge_plus.output_schema import ConciergePlusStructured


class ConciergePlusSubAgent(BaseSubAgent):
    """Concierge Plus — membership tier selection, enrolment, and benefit management."""

    name = "concierge_plus"
    system_prompt_path = "concierge_plus/prompt.md"
    output_schema: Type[BaseModel] = ConciergePlusStructured
    tools: list[str] = [
        "get_plus_tier_quote",
        "subscribe_to_plus",
        "redeem_plus_benefit",
        "get_my_plus_status",
        "cancel_plus",
        "pause_plus",
    ]

    def _build_summary(self, structured: dict, entities: dict) -> str:
        sub = structured.get("my_subscription")
        if sub:
            tier = sub.get("display_name", sub.get("tier", "")).title()
            remaining = structured.get("remaining_benefits", {})
            loaner = remaining.get("loaner_days_remaining", 0)
            discount = remaining.get("service_discount_pct", 0)
            parts = [f"You are a Plus {tier} member."]
            if loaner:
                parts.append(f"{loaner} loaner days remaining this year.")
            if discount:
                parts.append(f"{discount}% off your next service visit.")
            return " ".join(parts)

        recommended = structured.get("recommended_tier")
        tiers = structured.get("tier_comparison", [])
        if tiers:
            if recommended:
                rec_name = recommended.title()
                for t in tiers:
                    if t.get("tier") == recommended:
                        price = t.get("price_label", "")
                        return (
                            f"Three Concierge Plus tiers available. "
                            f"Recommended for you: {rec_name} at ₹{price}/year. "
                            f"Say 'subscribe to Plus {rec_name}' to get started."
                        )
            return (
                "Three Concierge Plus tiers available: Silver (₹4,999), "
                "Gold (₹14,999), and Platinum (₹39,999). Gold is our most popular tier."
            )
        return "Concierge Plus membership information retrieved."


# Register singleton at import time
register_sub_agent("concierge_plus", ConciergePlusSubAgent(), metadata={
    "display_name": "Concierge Plus",
    "charter": "Help you choose, manage, and use your Tata Concierge Plus membership benefits.",
    "lifecycle_stage": "loyalist",
    "icon": "workspace_premium",
})
