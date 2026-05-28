"""Visualizer Agent output schema."""

from __future__ import annotations

from typing import Literal

from pydantic import BaseModel


class GeneratedImage(BaseModel):
    url: str
    provenance: str = "Concept · AI-generated"
    stub: bool = False


class VisualizerStructured(BaseModel):
    images: list[GeneratedImage] = []
    model_id: str = ""
    scene_hint: str = ""
    job_id: str | None = None
    visual_hint: Literal["visualizer_result"] = "visualizer_result"
