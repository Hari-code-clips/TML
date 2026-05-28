"""Lifestyle Match sub-agent — personalized model recommendation via lifestyle quiz."""

from __future__ import annotations

from typing import Type

from pydantic import BaseModel

from app.agents.base import BaseSubAgent
from app.agents.registry import register_sub_agent
from app.agents.lifestyle_match.output_schema import LifestyleMatchStructured


class LifestyleMatchSubAgent(BaseSubAgent):
    """Lifestyle Match — asks 5 questions, ranks 16 Tata models, returns top 3."""

    name = "lifestyle_match"
    system_prompt_path = "lifestyle_match/prompt.md"
    output_schema: Type[BaseModel] = LifestyleMatchStructured
    tools: list[str] = [
        "score_lifestyle_match",
        "get_models",
        "compare_models",
    ]

    def _build_summary(self, structured: dict, entities: dict) -> str:
        quiz_state = structured.get("quiz_state", "asking")

        if quiz_state == "asking":
            next_q = structured.get("next_question", "")
            return f"Lifestyle quiz in progress. Next: {next_q}" if next_q else "Let me find the right Tata for you."

        recs = structured.get("top_recommendations", [])
        if not recs:
            return "Analyzing your lifestyle to find the best match."

        top = recs[0] if recs else {}
        name = top.get("display_name", "")
        confidence = top.get("confidence", 0)
        reason = top.get("fit_reason", "")
        return (
            f"Top recommendation: {name} ({int(confidence * 100)}% fit). "
            f"{reason}"
        )


# Register singleton at import time
register_sub_agent("lifestyle_match", LifestyleMatchSubAgent(), metadata={
    "display_name": "Lifestyle Match",
    "charter": "Match your lifestyle, family size, and commute to the perfect Tata model via smart quiz.",
    "lifecycle_stage": "research",
    "icon": "psychology",
})
