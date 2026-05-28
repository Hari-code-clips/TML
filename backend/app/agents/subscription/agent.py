"""Subscription sub-agent — Orix subscription quotes and contract drafting."""

from __future__ import annotations

from typing import Type

from pydantic import BaseModel

from app.agents.base import BaseSubAgent
from app.agents.registry import register_sub_agent
from app.agents.subscription.output_schema import SubscriptionStructured


class SubscriptionSubAgent(BaseSubAgent):
    """Subscription sub-agent — quotes Orix all-inclusive subscription plans."""

    name = "subscription"
    system_prompt_path = "subscription/prompt.md"
    output_schema: Type[BaseModel] = SubscriptionStructured
    tools: list[str] = [
        "get_subscription_quote",
        "compare_subscription_tenures",
        "draft_subscription_contract",
    ]

    def _build_summary(self, structured: dict, entities: dict) -> str:
        parts: list[str] = []

        quote = structured.get("quote")
        if quote:
            monthly = quote.get("monthly_inr", 0)
            tenure = quote.get("tenure_months", 24)
            city = quote.get("city", "")
            parts.append(
                f"₹{monthly:,}/month all-inclusive on a {tenure}-month subscription in {city}. "
                "24,000 km/year included. Powered by Orix."
            )

        compare = structured.get("compare_tenures")
        if compare and not quote:
            tenures = compare.get("tenures", {})
            amounts = [
                f"{t}m: ₹{tenures[t].get('monthly_inr', 0):,}"
                for t in ["18", "24", "36"]
                if t in tenures
            ]
            parts.append("Tenure options — " + ", ".join(amounts) + ". Powered by Orix.")

        contract = structured.get("contract_draft")
        if contract and contract.get("contract_id"):
            parts.append(f"Subscription contract {contract['contract_id']} drafted. Ready for signature.")

        return " ".join(parts) if parts else "Subscription information retrieved."


# Register singleton at import time
register_sub_agent("subscription", SubscriptionSubAgent(), metadata={
    "display_name": "Subscription",
    "charter": "Quote and draft flexible subscription plans — pay monthly, swap models, include service.",
    "lifecycle_stage": "purchase",
    "icon": "autorenew",
})
