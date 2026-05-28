"""Loaner Coordinator sub-agent."""

from __future__ import annotations

from typing import Type

from pydantic import BaseModel

from app.agents.base import BaseSubAgent
from app.agents.registry import register_sub_agent
from app.agents.loaner_coordinator.output_schema import LoanerStructured


class LoanerCoordinatorSubAgent(BaseSubAgent):
    """Arranges replacement vehicles during service visits."""

    name = "loaner_coordinator"
    system_prompt_path = "loaner_coordinator/prompt.md"
    output_schema: Type[BaseModel] = LoanerStructured
    tools: list[str] = ["request_loaner_vehicle"]

    def _build_summary(self, structured: dict, entities: dict) -> str:
        model = structured.get("loaner_model", "")
        pickup = structured.get("pickup_location", "")
        available = structured.get("available_from", "")
        if model:
            return (
                f"Loaner arranged: {model} available from {pickup}. "
                f"Ready: {available}. Gold/Platinum members get this free of charge."
            )
        return "Loaner vehicle request submitted."


register_sub_agent("loaner_coordinator", LoanerCoordinatorSubAgent(), metadata={
    "display_name": "Loaner Coordinator",
    "charter": "Arrange a courtesy loaner vehicle while your car is in for service.",
    "lifecycle_stage": "owner",
    "icon": "car_rental",
})
