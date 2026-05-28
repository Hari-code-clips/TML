"""Family Lifecycle Agent output schema."""

from __future__ import annotations

from typing import Literal

from pydantic import BaseModel


class VehicleRecommendation(BaseModel):
    model_id: str
    display_name: str
    reason: str


class FamilyLifecycleStructured(BaseModel):
    recorded_events: list[dict] = []
    recommendations: list[VehicleRecommendation] = []
    life_event_type: str | None = None
    message: str = ""
    visual_hint: Literal["lifecycle_milestone"] = "lifecycle_milestone"
