"""Test Drive Coach output schema."""

from __future__ import annotations

from typing import Literal

from pydantic import BaseModel


class TestDriveCoachStructured(BaseModel):
    dealer: dict = {}
    slot: str | None = None
    booking_id: str | None = None
    route_polyline: str = ""
    route_summary: str = ""
    waypoints: list[str] = []
    distance_km: float = 15.0
    duration_min: int = 25
    static_map_url: str = ""
    visual_hint: Literal["test_drive_route"] = "test_drive_route"
