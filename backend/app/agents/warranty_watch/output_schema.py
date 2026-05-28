"""Warranty Watch (reactive) output schema."""

from __future__ import annotations

from typing import Literal

from pydantic import BaseModel


class WarrantyWatchStructured(BaseModel):
    vin: str = ""
    warranty_until: str | None = None
    days_remaining: int = 0
    status: str = "active"
    amc_quote: dict | None = None
    suggest_amc: bool = False
    visual_hint: Literal["warranty_status"] = "warranty_status"
