"""Accident Helper sub-agent."""

from __future__ import annotations

from typing import Type

from pydantic import BaseModel

from app.agents.base import BaseSubAgent
from app.agents.registry import register_sub_agent
from app.agents.accident_helper.output_schema import AccidentHelperStructured


class AccidentHelperSubAgent(BaseSubAgent):
    """Guides customers through accident scene — FNOL, tow, police, RSA."""

    name = "accident_helper"
    system_prompt_path = "accident_helper/prompt.md"
    output_schema: Type[BaseModel] = AccidentHelperStructured
    tools: list[str] = [
        "file_fnol",
        "arrange_tow",
        "connect_to_police_helpline",
        "get_nearest_service_van",
    ]

    def _build_summary(self, structured: dict, entities: dict) -> str:
        parts: list[str] = ["Emergency helpline: 112 (police+ambulance), 1800 209 8282 (Tata RSA)."]
        fnol = structured.get("fnol") or {}
        if fnol.get("incident_id"):
            parts.append(f"FNOL filed (ID: {fnol['incident_id']}). Surveyor will contact within 24h.")
        tow = structured.get("tow") or {}
        if tow.get("tow_id"):
            parts.append(f"Tow truck dispatched — ETA {tow.get('eta_minutes', '?')} minutes.")
        return " ".join(parts)


register_sub_agent("accident_helper", AccidentHelperSubAgent(), metadata={
    "display_name": "Accident Helper",
    "charter": "Guide you through FNOL, tow dispatch, insurance claim, and rental arrangement after an accident.",
    "lifecycle_stage": "owner",
    "icon": "car_crash",
})
