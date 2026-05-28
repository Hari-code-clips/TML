"""EV Advisor sub-agent output schema."""

from __future__ import annotations

from typing import Literal

from pydantic import BaseModel


class ChargingStop(BaseModel):
    name: str
    km_from_origin: int
    charge_minutes: int
    final_soc_pct: int
    operator: str
    lat: float | None = None
    lng: float | None = None


class TripPlan(BaseModel):
    origin: str
    destination: str
    distance_km: int
    stops: list[ChargingStop]
    total_trip_hr: float
    driving_hr: float
    charging_hr: float
    static_map_url: str | None = None
    route_polyline: str | None = None
    map_unavailable: bool = False


class ChargingStation(BaseModel):
    id: str
    name: str
    operator: str
    lat: float
    lng: float
    distance_km: float
    kw: int
    available_slots: int
    price_per_kwh_inr: float


class BatteryHealth(BaseModel):
    vin: str
    soh_pct: int
    cycle_count: int
    thermal_state: str


class TcoComparison(BaseModel):
    ev_model: str
    ice_alternative: str
    years: int
    annual_km: int
    ev_total_inr: int
    ice_total_inr: int
    lifetime_savings_inr: int


class EvAdvisorStructured(BaseModel):
    trip_plan: TripPlan | None = None
    charging_stations: list[ChargingStation] | None = None
    battery_health: BatteryHealth | None = None
    tco: TcoComparison | None = None
    visual_hint: Literal[
        "trip_map", "trip_plan", "charger_list", "tco_comparison"
    ] = "trip_plan"
