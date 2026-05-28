"""Test Drive Coach sub-agent — books slots and suggests routes."""

from __future__ import annotations

from typing import Type

from pydantic import BaseModel

from app.agents.base import BaseSubAgent
from app.agents.registry import register_sub_agent
from app.agents.test_drive_coach.output_schema import TestDriveCoachStructured
from app.graphs.state import SubAgentOutput


class TestDriveCoachSubAgent(BaseSubAgent):
    """Books test drives and generates a recommended 15km route."""

    name = "test_drive_coach"
    system_prompt_path = "test_drive_coach/prompt.md"
    output_schema: Type[BaseModel] = TestDriveCoachStructured
    tools: list[str] = [
        "book_test_drive",
        "suggest_test_drive_route",
        "get_static_map",
    ]

    def _build_summary(self, structured: dict, entities: dict) -> str:
        dealer = structured.get("dealer", {})
        dealer_name = dealer.get("name", "the dealer")
        slot = structured.get("slot", "")
        route_summary = structured.get("route_summary", "")
        parts: list[str] = []
        if slot:
            parts.append(f"Test drive booked at {dealer_name} for {slot}.")
        if route_summary:
            parts.append(f"Recommended route: {route_summary}")
        return " ".join(parts) if parts else "Test drive details prepared."


register_sub_agent("test_drive_coach", TestDriveCoachSubAgent(), metadata={
    "display_name": "Test Drive Coach",
    "charter": "Book slots at the nearest dealer, suggest a route that highlights the car, and send confirmation.",
    "lifecycle_stage": "research",
    "icon": "route",
})
