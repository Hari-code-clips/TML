"""Loyalty Tier Manager output schema."""

from __future__ import annotations

from typing import Literal

from pydantic import BaseModel


class LoyaltyStructured(BaseModel):
    tier: str = "bronze"
    points: int = 0
    next_tier_at: int | None = None
    points_to_next_tier: int = 0
    benefits_unlocked: list[str] = []
    recent_event: dict | None = None
    visual_hint: Literal["loyalty_card"] = "loyalty_card"
