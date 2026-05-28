"""Roadside sub-agent output schema."""

from __future__ import annotations

from typing import Literal

from pydantic import BaseModel


class NearestVan(BaseModel):
    van_id: str
    technician_name: str
    technician_phone: str
    eta_minutes: int
    lat: float
    lng: float
    distance_km: float


class DispatchRecord(BaseModel):
    dispatch_id: str
    van_id: str
    nature: str
    status: str
    reversible_until: str


class RoadsideStructured(BaseModel):
    nearest_van: NearestVan | None = None
    dispatch: DispatchRecord | None = None
    helpline: str = "1800 209 8282"
    location_confirmed: str | None = None
    static_map_url: str | None = None
    visual_hint: Literal["rsa_dispatch"] = "rsa_dispatch"
