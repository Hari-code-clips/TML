"""Upgrade Concierge output schema."""

from __future__ import annotations

from typing import Literal

from pydantic import BaseModel


class UpgradeStructured(BaseModel):
    current_vehicle: str = ""
    recommended_upgrade: str = ""
    exchange_value_inr: int = 0
    loyalty_discount_inr: int = 0
    new_vehicle_price_inr: int = 0
    effective_price_inr: int = 0
    total_savings_inr: int = 0
    emi_estimate_inr: int = 0
    offer_valid_days: int = 30
    visual_hint: Literal["upgrade_offer"] = "upgrade_offer"
