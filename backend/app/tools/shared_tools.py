"""Shared tools — Maps platform tools available to all agents.

Tools registered here are owned by "shared" and carry READ_ONLY reversibility
(all four are idempotent lookups with no side-effects).

Registered tools:
    get_static_map      — return a Static Maps URL for embedding
    get_route_polyline  — return directions polyline + distance/duration
    geocode             — address -> lat/lng
    reverse_geocode     — lat/lng -> formatted address
"""

from __future__ import annotations

from pydantic import BaseModel, ConfigDict

from app.tools.registry import ReversibilityTag, Tool, register_tool


# ---------------------------------------------------------------------------
# Parameter models
# ---------------------------------------------------------------------------


class GetStaticMapParams(BaseModel):
    model_config = ConfigDict(extra="forbid")

    center_lat: float
    center_lng: float
    zoom: int = 13
    width_px: int = 640
    height_px: int = 360
    markers: list[dict] | None = None


class GetRoutePolylineParams(BaseModel):
    model_config = ConfigDict(extra="forbid")

    origin: str
    destination: str
    waypoints: list[str] | None = None
    travel_mode: str = "driving"


class GeocodeParams(BaseModel):
    model_config = ConfigDict(extra="forbid")

    address: str


class ReverseGeocodeParams(BaseModel):
    model_config = ConfigDict(extra="forbid")

    lat: float
    lng: float


# ---------------------------------------------------------------------------
# Handlers (thin wrappers around the provider)
# ---------------------------------------------------------------------------


async def _handle_get_static_map(
    center_lat: float,
    center_lng: float,
    zoom: int = 13,
    width_px: int = 640,
    height_px: int = 360,
    markers: list[dict] | None = None,
) -> dict:
    from app.providers.gemini_maps import get_static_map

    url = await get_static_map(
        center_lat=center_lat,
        center_lng=center_lng,
        zoom=zoom,
        size_px=(width_px, height_px),
        markers=markers,
    )
    return {"static_map_url": url}


async def _handle_get_route_polyline(
    origin: str,
    destination: str,
    waypoints: list[str] | None = None,
    travel_mode: str = "driving",
) -> dict:
    from app.providers.gemini_maps import get_route_polyline

    return await get_route_polyline(
        origin=origin,
        destination=destination,
        waypoints=waypoints,
        travel_mode=travel_mode,
    )


async def _handle_geocode(address: str) -> dict:
    from app.providers.gemini_maps import geocode

    result = await geocode(address)
    if result is None:
        return {"error": "Address not found", "address": address}
    return result


async def _handle_reverse_geocode(lat: float, lng: float) -> dict:
    from app.providers.gemini_maps import reverse_geocode

    result = await reverse_geocode(lat, lng)
    if result is None:
        return {"error": "No address found for coordinates", "lat": lat, "lng": lng}
    return result


# ---------------------------------------------------------------------------
# Tool registration (runs at import time)
# ---------------------------------------------------------------------------

register_tool(Tool(
    name="get_static_map",
    description=(
        "Return a Google Maps Static API URL for embedding as an <img> src. "
        "Accepts center coordinates, zoom level, and optional markers."
    ),
    parameters=GetStaticMapParams,
    reversibility=ReversibilityTag.READ_ONLY,
    handler=_handle_get_static_map,
    owner_agent="shared",
))

register_tool(Tool(
    name="get_route_polyline",
    description=(
        "Return driving/walking directions between two locations: "
        "encoded polyline, total distance (metres), total duration (seconds), "
        "and a static map URL with the route drawn on it."
    ),
    parameters=GetRoutePolylineParams,
    reversibility=ReversibilityTag.READ_ONLY,
    handler=_handle_get_route_polyline,
    owner_agent="shared",
))

register_tool(Tool(
    name="geocode",
    description=(
        "Convert a free-form address string to latitude/longitude coordinates "
        "and a normalized formatted address."
    ),
    parameters=GeocodeParams,
    reversibility=ReversibilityTag.READ_ONLY,
    handler=_handle_geocode,
    owner_agent="shared",
))

register_tool(Tool(
    name="reverse_geocode",
    description=(
        "Convert latitude/longitude coordinates to a formatted address string."
    ),
    parameters=ReverseGeocodeParams,
    reversibility=ReversibilityTag.READ_ONLY,
    handler=_handle_reverse_geocode,
    owner_agent="shared",
))
