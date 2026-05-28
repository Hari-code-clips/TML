"""First Drive sub-agent."""

from __future__ import annotations

from typing import Type

from pydantic import BaseModel

from app.agents.base import BaseSubAgent
from app.agents.registry import register_sub_agent
from app.agents.first_drive.output_schema import FirstDriveStructured


class FirstDriveSubAgent(BaseSubAgent):
    """Captures first-drive feedback and NPS 24 hours after delivery."""

    name = "first_drive"
    system_prompt_path = "first_drive/prompt.md"
    output_schema: Type[BaseModel] = FirstDriveStructured
    tools: list[str] = ["record_first_drive_feedback"]

    def _build_summary(self, structured: dict, entities: dict) -> str:
        nps = structured.get("nps")
        captured = structured.get("feedback_captured", False)
        if captured and nps is not None:
            category = "promoter" if nps >= 9 else ("passive" if nps >= 7 else "detractor")
            return (
                f"First drive feedback captured! NPS: {nps}/10 ({category}). "
                "Thank you for your response — your experience matters to us."
            )
        return "Thank you for sharing your first drive experience!"


register_sub_agent("first_drive", FirstDriveSubAgent(), metadata={
    "display_name": "First Drive",
    "charter": "Capture first-drive feedback, unlock welcome offers, and schedule your 500 km first service.",
    "lifecycle_stage": "owner",
    "icon": "flag",
})
