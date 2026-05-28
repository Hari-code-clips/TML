"""Warranty Watch sub-agent (reactive counterpart to the autonomous proactive agent)."""

from __future__ import annotations

from typing import Type

from pydantic import BaseModel

from app.agents.base import BaseSubAgent
from app.agents.registry import register_sub_agent
from app.agents.warranty_watch.output_schema import WarrantyWatchStructured


class WarrantyWatchSubAgent(BaseSubAgent):
    """Fetches warranty status and suggests AMC extension when appropriate."""

    name = "warranty_watch"
    system_prompt_path = "warranty_watch/prompt.md"
    output_schema: Type[BaseModel] = WarrantyWatchStructured
    tools: list[str] = ["get_warranty_status", "quote_amc_extension"]

    def _build_summary(self, structured: dict, entities: dict) -> str:
        vin = structured.get("vin", "your vehicle")
        days = structured.get("days_remaining", 0)
        warranty_until = structured.get("warranty_until", "")
        status = structured.get("status", "")
        amc = structured.get("amc_quote") or {}

        if status == "expired":
            msg = f"Warranty for {vin} has expired."
        elif days <= 90:
            msg = f"Warranty for {vin} expires in {days} days ({warranty_until})."
        else:
            msg = f"Warranty for {vin} is active until {warranty_until} ({days} days remaining)."

        if amc.get("price_inr"):
            years = amc.get("amc_duration_years", 3)
            price = amc["price_inr"]
            msg += f" AMC extension available: ₹{price:,} for {years} years."

        return msg


register_sub_agent("warranty_watch", WarrantyWatchSubAgent(), metadata={
    "display_name": "Warranty Watch",
    "charter": "Check warranty validity, extended warranty options, and AMC renewal for your vehicle.",
    "lifecycle_stage": "owner",
    "icon": "verified_user",
})
