"""EV Advisor tools — charging, trip planning, battery health, TCO, map enrichment.

Wires tools to app/adapters/tata_power_ez.py and app/providers/gemini_maps.py.
Registered at import time.
"""

from __future__ import annotations

from pydantic import BaseModel, ConfigDict

from app.tools.registry import ReversibilityTag, Tool, register_tool


# ---------------------------------------------------------------------------
# Parameter models
# ---------------------------------------------------------------------------


class GetChargingStationsParams(BaseModel):
    model_config = ConfigDict(extra="forbid")
    lat: float
    lng: float
    radius_km: float = 20.0
    network: str | None = None


class PlanEvTripParams(BaseModel):
    model_config = ConfigDict(extra="forbid")
    model_id: str
    variant: str | None = None
    origin: str
    destination: str
    starting_soc: int | None = None


class GetBatteryHealthParams(BaseModel):
    model_config = ConfigDict(extra="forbid")
    vin: str


class GetTcoComparisonParams(BaseModel):
    model_config = ConfigDict(extra="forbid")
    ev_model: str
    ice_alternative: str
    annual_km: int = 15_000
    years: int = 5


class ReserveChargerParams(BaseModel):
    model_config = ConfigDict(extra="forbid")
    charger_id: str
    slot_start: str
    slot_end: str
    customer_phone: str


# Note: get_static_map, get_route_polyline, reverse_geocode are registered
# in shared_tools.py (owner_agent="shared"). The EV Advisor agent references
# them by name in its tools list — no re-registration needed here.


# ---------------------------------------------------------------------------
# Handlers
# ---------------------------------------------------------------------------


async def _handle_get_charging_stations(
    lat: float,
    lng: float,
    radius_km: float = 20.0,
    network: str | None = None,
) -> dict:
    from app.adapters.tata_power_ez import get_charging_stations
    return await get_charging_stations(lat, lng, radius_km, network)


async def _handle_plan_ev_trip(
    model_id: str,
    variant: str | None = None,
    origin: str = "",
    destination: str = "",
    starting_soc: int | None = None,
) -> dict:
    from app.adapters.tata_power_ez import plan_ev_trip
    return await plan_ev_trip(model_id, variant, origin, destination, starting_soc)


async def _handle_get_battery_health(vin: str) -> dict:
    from app.adapters.tata_power_ez import get_battery_health
    return await get_battery_health(vin)


async def _handle_get_tco_comparison(
    ev_model: str,
    ice_alternative: str,
    annual_km: int = 15_000,
    years: int = 5,
) -> dict:
    from app.adapters.tata_power_ez import get_tco_comparison
    return await get_tco_comparison(ev_model, ice_alternative, annual_km, years)


async def _handle_reserve_charger(
    charger_id: str,
    slot_start: str,
    slot_end: str,
    customer_phone: str,
) -> dict:
    from app.adapters.tata_power_ez import reserve_charger
    return await reserve_charger(charger_id, slot_start, slot_end, customer_phone)


# get_static_map and get_route_polyline are registered in shared_tools.py


# ---------------------------------------------------------------------------
# Tool registrations
# ---------------------------------------------------------------------------

register_tool(Tool(
    name="get_charging_stations",
    description=(
        "Find Tata Power EZ and partner charging stations near a lat/lng. "
        "Returns up to 10 stations sorted by distance."
    ),
    parameters=GetChargingStationsParams,
    reversibility=ReversibilityTag.READ_ONLY,
    handler=_handle_get_charging_stations,
    owner_agent="ev_advisor",
))

register_tool(Tool(
    name="plan_ev_trip",
    description=(
        "Plan an EV trip with charging stops. Returns distance, mandatory stops, "
        "charge times, and total trip duration."
    ),
    parameters=PlanEvTripParams,
    reversibility=ReversibilityTag.READ_ONLY,
    handler=_handle_plan_ev_trip,
    owner_agent="ev_advisor",
))

register_tool(Tool(
    name="get_battery_health",
    description=(
        "Get battery state of health for a VIN from iRA telemetry. "
        "Returns SOH%, cycle count, thermal state."
    ),
    parameters=GetBatteryHealthParams,
    reversibility=ReversibilityTag.READ_ONLY,
    handler=_handle_get_battery_health,
    owner_agent="ev_advisor",
))

register_tool(Tool(
    name="get_tco_comparison",
    description=(
        "Compare total cost of ownership (TCO) between an EV and ICE alternative "
        "over a specified number of years."
    ),
    parameters=GetTcoComparisonParams,
    reversibility=ReversibilityTag.READ_ONLY,
    handler=_handle_get_tco_comparison,
    owner_agent="ev_advisor",
))

register_tool(Tool(
    name="reserve_charger",
    description=(
        "Reserve a Tata Power EZ charging slot. "
        "Reversible up to 30 minutes before the slot start."
    ),
    parameters=ReserveChargerParams,
    reversibility=ReversibilityTag.REVERSIBLE,
    handler=_handle_reserve_charger,
    owner_agent="ev_advisor",
))

# get_static_map and get_route_polyline are registered in shared_tools.py
# The ev_advisor agent references them by name in its tools list.
