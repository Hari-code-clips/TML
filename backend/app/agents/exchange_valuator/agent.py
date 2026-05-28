"""Exchange Valuator sub-agent."""

from __future__ import annotations

from typing import Type

from pydantic import BaseModel

from app.agents.base import BaseSubAgent
from app.agents.registry import register_sub_agent
from app.agents.exchange_valuator.output_schema import ExchangeValuatorStructured


class ExchangeValuatorSubAgent(BaseSubAgent):
    """Estimates exchange/trade-in value from photos + declared details."""

    name = "exchange_valuator"
    system_prompt_path = "exchange_valuator/prompt.md"
    output_schema: Type[BaseModel] = ExchangeValuatorStructured
    tools: list[str] = ["evaluate_exchange_photos", "get_exchange_valuation"]

    def _build_summary(self, structured: dict, entities: dict) -> str:
        val = structured.get("valuation") or {}
        low = val.get("price_range_low", 0)
        high = val.get("price_range_high", 0)
        pa = structured.get("photo_analysis") or {}
        make = pa.get("make", "")
        model = pa.get("model", "")
        if low and high:
            return (
                f"Indicative exchange value for your {make} {model}: "
                f"₹{low // 100_000:.1f}L – ₹{high // 100_000:.1f}L. "
                "Schedule a physical inspection for the final offer."
            )
        return "Exchange valuation prepared. Schedule a physical inspection for the final offer."


register_sub_agent("exchange_valuator", ExchangeValuatorSubAgent(), metadata={
    "display_name": "Exchange Valuator",
    "charter": "Instant OBD-based valuation of your current car, with exchange bonus offers.",
    "lifecycle_stage": "purchase",
    "icon": "swap_horiz",
})
