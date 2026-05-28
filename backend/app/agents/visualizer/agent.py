"""Visualizer sub-agent — generates lifestyle concept images for Tata vehicles."""

from __future__ import annotations

from typing import Type

from pydantic import BaseModel

from app.agents.base import BaseSubAgent
from app.agents.registry import register_sub_agent
from app.agents.visualizer.output_schema import VisualizerStructured
from app.graphs.state import SubAgentOutput


class VisualizerSubAgent(BaseSubAgent):
    """Generates 1-3 contextual AI concept images for a Tata vehicle model."""

    name = "visualizer"
    system_prompt_path = "visualizer/prompt.md"
    output_schema: Type[BaseModel] = VisualizerStructured
    tools: list[str] = ["generate_visual"]

    def _build_summary(self, structured: dict, entities: dict) -> str:
        images = structured.get("images", [])
        model_id = structured.get("model_id", "the vehicle")
        n = len(images)
        stub_count = sum(1 for img in images if img.get("stub", False))
        note = " (concept stubs — live image generation pending API activation)" if stub_count else ""
        if n:
            return (
                f"Generated {n} concept image{'s' if n != 1 else ''} of the Tata {model_id}.{note} "
                "All images are AI-generated concepts marked with provenance."
            )
        return f"Could not generate images for Tata {model_id}. Please try again."


# Register singleton
register_sub_agent("visualizer", VisualizerSubAgent(), metadata={
    "display_name": "Visualizer",
    "charter": "Generate AI lifestyle images of your family in a Tata vehicle using Gemini Flash.",
    "lifecycle_stage": "research",
    "icon": "image",
})
