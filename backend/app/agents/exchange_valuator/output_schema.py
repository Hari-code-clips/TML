"""Exchange Valuator output schema."""

from __future__ import annotations

from typing import Literal

from pydantic import BaseModel


class PhotoAnalysis(BaseModel):
    make: str = ""
    model: str = ""
    year_estimate: int | None = None
    condition: str = ""
    condition_score: int = 0
    confidence: str = "medium"
    stub: bool = True


class Valuation(BaseModel):
    price_range_low: int = 0
    price_range_high: int = 0
    midpoint_inr: int = 0
    disclaimer: str = "Indicative only. Subject to physical evaluation."


class ExchangeValuatorStructured(BaseModel):
    photo_analysis: PhotoAnalysis | None = None
    valuation: Valuation | None = None
    inspection_slot: dict | None = None
    visual_hint: Literal["exchange_panel"] = "exchange_panel"
