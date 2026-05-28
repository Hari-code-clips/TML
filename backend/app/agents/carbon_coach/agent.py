"""Carbon Coach sub-agent."""

from __future__ import annotations

from typing import Type

from pydantic import BaseModel

from app.agents.base import BaseSubAgent
from app.agents.registry import register_sub_agent
from app.agents.carbon_coach.output_schema import CarbonCoachStructured


class CarbonCoachSubAgent(BaseSubAgent):
    """Tracks CO2 savings for EV owners and generates shareable summaries."""

    name = "carbon_coach"
    system_prompt_path = "carbon_coach/prompt.md"
    output_schema: Type[BaseModel] = CarbonCoachStructured
    tools: list[str] = ["get_carbon_savings", "share_carbon_summary"]

    def _build_summary(self, structured: dict, entities: dict) -> str:
        saved = structured.get("co2_kg_saved", 0)
        trees = structured.get("trees_equivalent", 0)
        km = structured.get("distance_km", 0)
        period = structured.get("period_days", 30)
        share_url = structured.get("share_url", "")

        if saved:
            msg = (
                f"In the past {period} days, you drove {km:,} km and saved {saved:.1f} kg CO2 "
                f"— equivalent to planting {trees:.1f} tree{'s' if trees != 1 else ''}! "
            )
            if share_url:
                msg += f"Share your impact: {share_url}"
            return msg
        return "CO2 savings calculated. Every km in your EV makes a difference!"


register_sub_agent("carbon_coach", CarbonCoachSubAgent(), metadata={
    "display_name": "Carbon Coach",
    "charter": "Track your CO2 savings versus petrol, earn green badges, and compare your environmental impact.",
    "lifecycle_stage": "owner",
    "icon": "eco",
})
