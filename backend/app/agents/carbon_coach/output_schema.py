"""Carbon Coach output schema."""

from __future__ import annotations

from typing import Literal

from pydantic import BaseModel


class CarbonCoachStructured(BaseModel):
    vin: str = ""
    period_days: int = 30
    distance_km: int = 0
    co2_kg_saved: float = 0.0
    trees_equivalent: float = 0.0
    share_url: str = ""
    ice_co2_kg: float = 0.0
    ev_co2_kg: float = 0.0
    visual_hint: Literal["carbon_coach"] = "carbon_coach"
