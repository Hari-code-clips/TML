"""Home Charger sub-agent."""

from __future__ import annotations

from typing import Type

from pydantic import BaseModel

from app.agents.base import BaseSubAgent
from app.agents.registry import register_sub_agent
from app.agents.home_charger.output_schema import HomeChargerStructured


class HomeChargerSubAgent(BaseSubAgent):
    """Coordinates Tata Power EZ home charger installation for EV customers."""

    name = "home_charger"
    system_prompt_path = "home_charger/prompt.md"
    output_schema: Type[BaseModel] = HomeChargerStructured
    tools: list[str] = ["schedule_site_survey", "get_install_quote"]

    def _build_summary(self, structured: dict, entities: dict) -> str:
        survey = structured.get("survey_slot") or {}
        quote = structured.get("quote") or {}
        parts: list[str] = []
        if survey.get("survey_id"):
            slot = survey.get("slot", "")
            parts.append(f"Site survey scheduled for {slot} by Tata Power EZ engineer.")
        if quote.get("recommended_charger"):
            charger = quote["recommended_charger"]
            total = charger.get("total_inr", 0)
            parts.append(
                f"Recommended: {charger.get('model', 'AC Charger')} — ₹{total:,} all-in. "
                "FAME-II subsidy of ₹6,000 applies."
            )
        return " ".join(parts) if parts else "Home charger consultation initiated."


register_sub_agent("home_charger", HomeChargerSubAgent(), metadata={
    "display_name": "Home Charger",
    "charter": "Survey your home wiring, recommend a charger, and schedule Tata Power EZ installation.",
    "lifecycle_stage": "owner",
    "icon": "home",
})
