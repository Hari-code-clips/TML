"""Delivery Tracker output schema."""

from __future__ import annotations

from typing import Literal

from pydantic import BaseModel


class Milestone(BaseModel):
    stage: str
    status: str  # completed | in_progress | pending
    eta: str | None = None


class DeliveryStructured(BaseModel):
    milestones: list[Milestone] = []
    current_stage: str = ""
    delivery_eta: str | None = None
    booking_id: str = ""
    delivery_slot_id: str | None = None
    visual_hint: Literal["delivery_timeline"] = "delivery_timeline"
