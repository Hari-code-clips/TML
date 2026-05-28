"""Accident Helper output schema."""

from __future__ import annotations

from typing import Literal

from pydantic import BaseModel


class AccidentHelperStructured(BaseModel):
    incident_id: str | None = None
    everyone_safe: bool = True
    fnol: dict | None = None
    tow: dict | None = None
    police_contacts: dict | None = None
    rsa_helpline: str = "1800 209 8282"
    aig_claims: str = "1800 266 7780"
    visual_hint: Literal["accident_fnol"] = "accident_fnol"
