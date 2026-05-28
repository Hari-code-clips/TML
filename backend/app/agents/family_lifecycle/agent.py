"""Family Lifecycle sub-agent."""

from __future__ import annotations

from typing import Type

from pydantic import BaseModel

from app.agents.base import BaseSubAgent
from app.agents.registry import register_sub_agent
from app.agents.family_lifecycle.output_schema import FamilyLifecycleStructured


class FamilyLifecycleSubAgent(BaseSubAgent):
    """Captures life events and suggests matching Tata vehicles."""

    name = "family_lifecycle"
    system_prompt_path = "family_lifecycle/prompt.md"
    output_schema: Type[BaseModel] = FamilyLifecycleStructured
    tools: list[str] = ["record_life_event"]

    def _build_summary(self, structured: dict, entities: dict) -> str:
        event_type = structured.get("life_event_type", "")
        recs = structured.get("recommendations", [])
        events = structured.get("recorded_events", [])

        parts: list[str] = []
        if events:
            event_human = event_type.replace("_", " ").title() if event_type else "life event"
            parts.append(f"Life event recorded: {event_human}.")
        if recs:
            names = [r.get("display_name", r.get("model_id", "")) for r in recs[:2]]
            parts.append(f"Based on your life stage, we recommend: {', '.join(names)}.")
        return " ".join(parts) if parts else "Life event noted. We'll personalize your vehicle recommendations."


register_sub_agent("family_lifecycle", FamilyLifecycleSubAgent(), metadata={
    "display_name": "Family Lifecycle",
    "charter": "Record life events (new baby, school admission, job change) and update vehicle recommendations.",
    "lifecycle_stage": "loyalist",
    "icon": "family_restroom",
})
