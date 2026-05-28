"""App Pairing Agent output schema."""

from __future__ import annotations

from typing import Literal

from pydantic import BaseModel


class AppPairingStructured(BaseModel):
    pairing_link: str = ""
    deep_link: str = ""
    qr_url: str = ""
    vin: str = ""
    instructions: list[str] = []
    expires_in_minutes: int = 30
    visual_hint: Literal["app_pairing_steps"] = "app_pairing_steps"
