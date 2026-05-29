"""Roadside tools — RSA van lookup, dispatch, cancel, geocoding, map.

Wires tools to app/adapters/tata_rsa.py and app/providers/gemini_maps.py.
Registered at import time.
"""

from __future__ import annotations

from pydantic import BaseModel, ConfigDict

from app.tools.registry import ReversibilityTag, Tool, register_tool


# ---------------------------------------------------------------------------
# Parameter models
# ---------------------------------------------------------------------------


class GetNearestServiceVanParams(BaseModel):
    model_config = ConfigDict(extra="forbid")
    lat: float
    lng: float


class DispatchRsaParams(BaseModel):
    model_config = ConfigDict(extra="forbid")
    vin: str
    location: str
    nature: str
    customer_phone: str
    customer_id: str | None = None


class CancelRsaDispatchParams(BaseModel):
    model_config = ConfigDict(extra="forbid")
    dispatch_id: str


# reverse_geocode and get_static_map are registered in shared_tools.py
# (owner_agent="shared"). Roadside agent references them by name.


# ---------------------------------------------------------------------------
# Handlers
# ---------------------------------------------------------------------------


async def _handle_get_nearest_service_van(lat: float, lng: float) -> dict:
    from app.adapters.tata_rsa import get_nearest_service_van
    return await get_nearest_service_van(lat, lng)


async def _handle_dispatch_rsa(
    vin: str,
    location: str,
    nature: str,
    customer_phone: str,
    customer_id: str | None = None,
) -> dict:
    from app.adapters.tata_rsa import dispatch_rsa
    from app.utils.plus_check import get_customer_plus_tier, is_priority_tier

    tier = await get_customer_plus_tier(customer_id)
    priority = is_priority_tier(tier)
    result = await dispatch_rsa(vin, location, nature, customer_phone, priority_dispatch=priority)
    if priority:
        result["plus_tier"] = tier
        result["plus_badge"] = "PLUS PRIORITY"
    return result


async def _handle_cancel_rsa_dispatch(dispatch_id: str) -> dict:
    from app.adapters.tata_rsa import cancel_rsa_dispatch
    return await cancel_rsa_dispatch(dispatch_id)


# reverse_geocode and get_static_map handlers are in shared_tools.py


# ---------------------------------------------------------------------------
# Tool registrations
# ---------------------------------------------------------------------------

register_tool(Tool(
    name="get_nearest_service_van",
    description=(
        "Find the nearest Tata RSA service van to the customer's location. "
        "Returns van ID, technician details, ETA, and distance."
    ),
    parameters=GetNearestServiceVanParams,
    reversibility=ReversibilityTag.READ_ONLY,
    handler=_handle_get_nearest_service_van,
    owner_agent="roadside",
))

register_tool(Tool(
    name="dispatch_rsa",
    description=(
        "Dispatch a Tata RSA service van to the customer's location. "
        "GATED — requires explicit customer confirmation before execution. "
        "Reversible within 10 minutes after dispatch."
    ),
    parameters=DispatchRsaParams,
    reversibility=ReversibilityTag.GATED,
    handler=_handle_dispatch_rsa,
    owner_agent="roadside",
))

register_tool(Tool(
    name="cancel_rsa_dispatch",
    description=(
        "Cancel a previously dispatched RSA van. "
        "Only valid within 10 minutes of dispatch."
    ),
    parameters=CancelRsaDispatchParams,
    reversibility=ReversibilityTag.REVERSIBLE,
    handler=_handle_cancel_rsa_dispatch,
    owner_agent="roadside",
))

# reverse_geocode is registered in shared_tools.py
# The roadside agent references it by name in its tools list.
