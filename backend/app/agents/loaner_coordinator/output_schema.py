"""Loaner Coordinator output schema."""

from __future__ import annotations

from typing import Literal

from pydantic import BaseModel


class LoanerStructured(BaseModel):
    loaner_model: str = ""
    loaner_color: str = ""
    available_from: str = ""
    pickup_location: str = ""
    loaner_booking_id: str | None = None
    cost_per_day_inr: int | None = None
    visual_hint: Literal["loaner_card"] = "loaner_card"
