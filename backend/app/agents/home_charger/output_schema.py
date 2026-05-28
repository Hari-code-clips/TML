"""Home Charger Agent output schema."""

from __future__ import annotations

from typing import Literal

from pydantic import BaseModel


class HomeChargerStructured(BaseModel):
    survey_slot: dict | None = None
    quote: dict | None = None
    install_status: str = "pending_survey"
    subsidy_eligible: bool = True
    subsidy_note: str = "FAME-II subsidy of ₹6,000 applicable for BEV owners"
    visual_hint: Literal["home_charger_install"] = "home_charger_install"
