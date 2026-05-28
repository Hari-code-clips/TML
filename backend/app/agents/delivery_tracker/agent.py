"""Delivery Tracker sub-agent."""

from __future__ import annotations

from typing import Type

from pydantic import BaseModel

from app.agents.base import BaseSubAgent
from app.agents.registry import register_sub_agent
from app.agents.delivery_tracker.output_schema import DeliveryStructured


class DeliveryTrackerSubAgent(BaseSubAgent):
    """Tracks vehicle delivery milestones from booking to handover."""

    name = "delivery_tracker"
    system_prompt_path = "delivery_tracker/prompt.md"
    output_schema: Type[BaseModel] = DeliveryStructured
    tools: list[str] = ["get_delivery_milestones", "schedule_delivery"]

    def _build_summary(self, structured: dict, entities: dict) -> str:
        current_stage = structured.get("current_stage", "")
        eta = structured.get("delivery_eta", "")
        milestones = structured.get("milestones", [])
        completed = sum(1 for m in milestones if m.get("status") == "completed")
        total = len(milestones)
        stage_human = current_stage.replace("_", " ").title()
        if current_stage:
            return (
                f"Your vehicle is currently at: {stage_human} "
                f"({completed}/{total} stages complete). "
                f"Estimated delivery: {eta or 'see timeline'}."
            )
        return "Delivery status retrieved."


register_sub_agent("delivery_tracker", DeliveryTrackerSubAgent(), metadata={
    "display_name": "Delivery Tracker",
    "charter": "Real-time vehicle delivery status, estimated arrival, and pre-delivery inspection checklist.",
    "lifecycle_stage": "buyer",
    "icon": "local_shipping",
})
