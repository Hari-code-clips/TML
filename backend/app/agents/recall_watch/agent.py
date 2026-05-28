"""Recall Watch sub-agent (reactive)."""

from __future__ import annotations

from typing import Type

from pydantic import BaseModel

from app.agents.base import BaseSubAgent
from app.agents.registry import register_sub_agent
from app.agents.recall_watch.output_schema import RecallStructured


class RecallWatchSubAgent(BaseSubAgent):
    """Checks VIN for open recalls and schedules free repair appointments."""

    name = "recall_watch"
    system_prompt_path = "recall_watch/prompt.md"
    output_schema: Type[BaseModel] = RecallStructured
    tools: list[str] = ["check_recalls", "schedule_recall_repair"]

    def _build_summary(self, structured: dict, entities: dict) -> str:
        vin = structured.get("vin", "your vehicle")
        affected = structured.get("affected", False)
        count = structured.get("recall_count", 0)
        if not affected:
            return f"Good news — {vin} is not affected by any open Tata Motors recalls."
        recalls = structured.get("recall_details", [])
        severities = [r.get("severity", "") for r in recalls]
        has_critical = "critical" in severities
        msg = (
            f"Important: {vin} is affected by {count} recall{'s' if count != 1 else ''}. "
        )
        if has_critical:
            msg += "One recall is CRITICAL — please visit a dealer immediately. "
        msg += "All recall repairs are FREE of charge."
        return msg


register_sub_agent("recall_watch", RecallWatchSubAgent(), metadata={
    "display_name": "Recall Watch",
    "charter": "Check active safety recalls for your VIN and book free rectification at an authorized dealer.",
    "lifecycle_stage": "owner",
    "icon": "warning",
})
