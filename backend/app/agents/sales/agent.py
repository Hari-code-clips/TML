"""Sales sub-agent implementation."""

from __future__ import annotations

from typing import Type

from pydantic import BaseModel

from app.agents.base import BaseSubAgent
from app.agents.registry import register_sub_agent
from app.agents.sales.output_schema import SalesStructured
from app.graphs.state import SubAgentOutput


class SalesSubAgent(BaseSubAgent):
    """Sales sub-agent — helps customers browse, configure, price, and book."""

    name = "sales"
    system_prompt_path = "sales/prompt.md"
    output_schema: Type[BaseModel] = SalesStructured
    tools: list[str] = [
        "get_models",
        "get_variant",
        "compare_models",
        "get_on_road_price",
        "get_360_images",
        "book_test_drive",
        "reserve_vehicle",
        "handoff_to_dealer",
    ]

    def _build_summary(self, structured: dict, entities: dict) -> str:
        """Build a concise summary from the SalesStructured payload."""
        parts: list[str] = []

        models = structured.get("recommended_models", [])
        if models:
            if len(models) == 1:
                m = models[0]
                price_inr = m.get("starting_price_inr", 0)
                price_str = f"₹{price_inr // 100000:.2f}L" if price_inr else ""
                parts.append(
                    f"{m.get('display_name', m.get('model_id', 'the vehicle'))} "
                    f"({m.get('powertrain', '')}) starts at {price_str}."
                )
            else:
                names = " and ".join(m.get("display_name", m.get("model_id", "")) for m in models[:2])
                parts.append(f"Comparing {names} for you.")

        price = structured.get("on_road_price")
        if price and price.get("on_road_inr"):
            on_road = price["on_road_inr"]
            city = price.get("city", "")
            variant = price.get("variant", "")
            parts.append(
                f"On-road price in {city} for {variant}: "
                f"₹{on_road / 100000:.2f} lakh."
            )

        next_action = structured.get("next_action", "browse")
        if next_action == "test_drive":
            parts.append("Test drive booked successfully.")
        elif next_action == "reserve":
            parts.append("Reservation pending your confirmation.")

        return " ".join(parts) if parts else "Sales information retrieved."


# Register singleton at import time
register_sub_agent("sales", SalesSubAgent(), metadata={
    "display_name": "Sales",
    "charter": "Help you navigate the Tata lineup, configure variants, get on-road prices, and book test drives.",
    "lifecycle_stage": "research",
    "icon": "directions_car",
})
