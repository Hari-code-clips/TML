"""Gemini Maps Platform provider — static maps, directions, geocoding.

All four public functions use Google Maps APIs via the GEMINI_MAPS_API_KEY env var.
Errors raise ProviderUnavailable (from app.providers.exceptions).

Public API:
    get_static_map(center_lat, center_lng, zoom, size_px, markers) -> str
    get_route_polyline(origin, destination, waypoints, travel_mode)  -> dict
    geocode(address)                                                  -> dict | None
    reverse_geocode(lat, lng)                                         -> dict | None
"""

from __future__ import annotations

import os
import urllib.parse
from typing import Any

import httpx

from app.providers.exceptions import ProviderUnavailable

_TIMEOUT_S = 5.0
_MAPS_KEY_ENV = "GEMINI_MAPS_API_KEY"

_STATIC_MAPS_BASE = "https://maps.googleapis.com/maps/api/staticmap"
_DIRECTIONS_BASE = "https://maps.googleapis.com/maps/api/directions/json"
_GEOCODING_BASE = "https://maps.googleapis.com/maps/api/geocode/json"


def _api_key() -> str:
    key = os.environ.get(_MAPS_KEY_ENV, "")
    if not key:
        raise ProviderUnavailable(
            f"Missing environment variable {_MAPS_KEY_ENV}. "
            "Set it to a valid Google Maps API key."
        )
    return key


async def get_static_map(
    center_lat: float,
    center_lng: float,
    zoom: int = 13,
    size_px: tuple[int, int] = (640, 360),
    markers: list[dict] | None = None,
) -> str:
    """Return a signed URL for a Google Maps Static API image.

    The URL is safe to embed directly in an <img> src attribute.

    Args:
        center_lat:  Latitude of the map center.
        center_lng:  Longitude of the map center.
        zoom:        Zoom level (0-21).
        size_px:     Pixel size as (width, height). Default 640x360.
        markers:     Optional list of marker dicts. Each may include:
                       - lat (float)
                       - lng (float)
                       - color (str, optional)
                       - label (str, optional single uppercase char)

    Returns:
        A URL string.

    Raises:
        ProviderUnavailable: If the API key is missing or the request fails.
    """
    key = _api_key()
    params: list[tuple[str, str]] = [
        ("center", f"{center_lat},{center_lng}"),
        ("zoom", str(zoom)),
        ("size", f"{size_px[0]}x{size_px[1]}"),
        ("maptype", "roadmap"),
        ("key", key),
    ]

    if markers:
        for m in markers:
            parts: list[str] = []
            if m.get("color"):
                parts.append(f"color:{m['color']}")
            if m.get("label"):
                parts.append(f"label:{m['label']}")
            parts.append(f"{m['lat']},{m['lng']}")
            params.append(("markers", "|".join(parts)))

    return f"{_STATIC_MAPS_BASE}?{urllib.parse.urlencode(params)}"


async def get_route_polyline(
    origin: str,
    destination: str,
    waypoints: list[str] | None = None,
    travel_mode: str = "driving",
) -> dict:
    """Return route information including the encoded polyline.

    Args:
        origin:       Origin address or "lat,lng" string.
        destination:  Destination address or "lat,lng" string.
        waypoints:    Optional intermediate stops.
        travel_mode:  "driving" | "walking" | "bicycling" | "transit".

    Returns:
        {
          "polyline":       "<Google-encoded polyline string>",
          "distance_m":     int,
          "duration_s":     int,
          "static_map_url": "<URL with route overlay>"
        }

    Raises:
        ProviderUnavailable: On HTTP error or Google API error status.
    """
    key = _api_key()
    params: dict[str, str] = {
        "origin": origin,
        "destination": destination,
        "mode": travel_mode,
        "key": key,
    }
    if waypoints:
        params["waypoints"] = "|".join(waypoints)

    try:
        async with httpx.AsyncClient(timeout=_TIMEOUT_S) as client:
            resp = await client.get(_DIRECTIONS_BASE, params=params)
            resp.raise_for_status()
            data = resp.json()
    except httpx.TimeoutException as exc:
        raise ProviderUnavailable("Directions API timed out") from exc
    except httpx.HTTPStatusError as exc:
        raise ProviderUnavailable(
            f"Directions API HTTP {exc.response.status_code}"
        ) from exc
    except Exception as exc:
        raise ProviderUnavailable(f"Directions API error: {exc}") from exc

    status = data.get("status", "")
    if status != "OK":
        raise ProviderUnavailable(
            f"Directions API returned status {status!r}"
        )

    routes = data.get("routes", [])
    if not routes:
        raise ProviderUnavailable("Directions API returned no routes")

    route = routes[0]
    legs = route.get("legs", [])
    total_distance_m = sum(leg.get("distance", {}).get("value", 0) for leg in legs)
    total_duration_s = sum(leg.get("duration", {}).get("value", 0) for leg in legs)
    polyline = route.get("overview_polyline", {}).get("points", "")

    # Build a static map URL with the path overlay
    map_url = await _static_map_with_path(
        origin=origin,
        destination=destination,
        polyline=polyline,
        key=key,
    )

    return {
        "polyline": polyline,
        "distance_m": total_distance_m,
        "duration_s": total_duration_s,
        "static_map_url": map_url,
    }


async def geocode(address: str) -> dict | None:
    """Geocode an address string to lat/lng.

    Args:
        address: Free-form address string.

    Returns:
        {"lat": float, "lng": float, "formatted_address": str} or None if not found.

    Raises:
        ProviderUnavailable: On HTTP error.
    """
    key = _api_key()
    params = {"address": address, "key": key}

    try:
        async with httpx.AsyncClient(timeout=_TIMEOUT_S) as client:
            resp = await client.get(_GEOCODING_BASE, params=params)
            resp.raise_for_status()
            data = resp.json()
    except httpx.TimeoutException as exc:
        raise ProviderUnavailable("Geocoding API timed out") from exc
    except httpx.HTTPStatusError as exc:
        raise ProviderUnavailable(
            f"Geocoding API HTTP {exc.response.status_code}"
        ) from exc
    except Exception as exc:
        raise ProviderUnavailable(f"Geocoding API error: {exc}") from exc

    status = data.get("status", "")
    if status == "ZERO_RESULTS":
        return None
    if status != "OK":
        raise ProviderUnavailable(f"Geocoding API returned status {status!r}")

    results = data.get("results", [])
    if not results:
        return None

    first = results[0]
    loc = first.get("geometry", {}).get("location", {})
    return {
        "lat": loc.get("lat"),
        "lng": loc.get("lng"),
        "formatted_address": first.get("formatted_address", address),
    }


async def reverse_geocode(lat: float, lng: float) -> dict | None:
    """Reverse-geocode lat/lng to a formatted address.

    Args:
        lat: Latitude.
        lng: Longitude.

    Returns:
        {"formatted_address": str} or None if not found.

    Raises:
        ProviderUnavailable: On HTTP error.
    """
    key = _api_key()
    params = {"latlng": f"{lat},{lng}", "key": key}

    try:
        async with httpx.AsyncClient(timeout=_TIMEOUT_S) as client:
            resp = await client.get(_GEOCODING_BASE, params=params)
            resp.raise_for_status()
            data = resp.json()
    except httpx.TimeoutException as exc:
        raise ProviderUnavailable("Reverse geocoding API timed out") from exc
    except httpx.HTTPStatusError as exc:
        raise ProviderUnavailable(
            f"Reverse geocoding API HTTP {exc.response.status_code}"
        ) from exc
    except Exception as exc:
        raise ProviderUnavailable(f"Reverse geocoding API error: {exc}") from exc

    status = data.get("status", "")
    if status == "ZERO_RESULTS":
        return None
    if status != "OK":
        raise ProviderUnavailable(
            f"Reverse geocoding API returned status {status!r}"
        )

    results = data.get("results", [])
    if not results:
        return None

    return {"formatted_address": results[0].get("formatted_address", "")}


# ---------------------------------------------------------------------------
# Internal helpers
# ---------------------------------------------------------------------------


async def _static_map_with_path(
    origin: str,
    destination: str,
    polyline: str,
    key: str,
    size_px: tuple[int, int] = (640, 360),
) -> str:
    """Build a Static Maps URL with the route polyline as an encoded path."""
    params: list[tuple[str, str]] = [
        ("size", f"{size_px[0]}x{size_px[1]}"),
        ("maptype", "roadmap"),
        ("markers", f"color:green|label:A|{origin}"),
        ("markers", f"color:red|label:B|{destination}"),
        ("key", key),
    ]
    if polyline:
        params.append(("path", f"enc:{polyline}"))

    return f"{_STATIC_MAPS_BASE}?{urllib.parse.urlencode(params)}"
