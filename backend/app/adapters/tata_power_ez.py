"""Tata Power EZ Charge + EV tools mock adapter.

No real HTTP. All values are deterministic from hashes and lookup tables.
"""

from __future__ import annotations

import hashlib
import math
from datetime import datetime, timedelta, timezone
from uuid import uuid4

# ---------------------------------------------------------------------------
# Charging station data
# ---------------------------------------------------------------------------

_STATION_NAMES = [
    "Tata Power EZ - Phoenix Mall",
    "Tata Power EZ - Forum Mall",
    "Statiq - Orion Mall",
    "ChargeZone - ITPL Tech Park",
    "Tata Power EZ - Whitefield Hub",
    "Tata Power EZ - HPCL Outlet NH-44",
    "ChargeZone - Mantri Square",
    "Tata Power EZ - Garuda Mall",
    "BPCL EV Point - Outer Ring Road",
    "Tata Power EZ - Koramangala",
]

_OPERATORS = ["Tata Power EZ", "Statiq", "ChargeZone", "BPCL EV"]
_KW_OPTIONS = [50, 60, 120, 150]
_PRICE_KWH_OPTIONS = [14, 15, 17, 18, 19, 21]


def _hash_int(seed: str, n: int) -> int:
    """Deterministic int in [0, n) seeded by a string."""
    h = int(hashlib.md5(seed.encode()).hexdigest(), 16)  # noqa: S324
    return h % n


async def get_charging_stations(
    lat: float,
    lng: float,
    radius_km: float,
    network: str | None = None,
) -> dict:
    """Return 5-10 deterministic charging stations within the radius."""
    seed_base = f"{lat:.4f},{lng:.4f},{radius_km}"
    n_stations = 5 + _hash_int(seed_base + "count", 6)  # 5-10

    stations = []
    for i in range(n_stations):
        sid = f"STN-{_hash_int(seed_base + str(i), 99999):05d}"
        name_idx = _hash_int(sid + "name", len(_STATION_NAMES))
        op_idx = _hash_int(sid + "op", len(_OPERATORS))
        kw_idx = _hash_int(sid + "kw", len(_KW_OPTIONS))
        price_idx = _hash_int(sid + "price", len(_PRICE_KWH_OPTIONS))

        operator = _OPERATORS[op_idx]
        if network and network.lower() not in operator.lower():
            operator = f"Tata Power EZ - {chr(65 + i)}"

        # Scatter stations within radius
        angle = (_hash_int(sid + "angle", 360)) * math.pi / 180
        dist_frac = (_hash_int(sid + "dist", 100) + 1) / 100
        dist_km = round(dist_frac * radius_km * 0.9, 2)
        s_lat = round(lat + (dist_km / 111) * math.cos(angle), 5)
        s_lng = round(lng + (dist_km / 111) * math.sin(angle), 5)

        stations.append({
            "id": sid,
            "name": _STATION_NAMES[name_idx],
            "operator": operator,
            "lat": s_lat,
            "lng": s_lng,
            "distance_km": dist_km,
            "kw": _KW_OPTIONS[kw_idx],
            "available_slots": _hash_int(sid + "slots", 5),  # 0-4
            "price_per_kwh_inr": _PRICE_KWH_OPTIONS[price_idx],
            "address": f"Station {sid}, {dist_km} km from ({lat},{lng})",
        })

    # Sort by distance
    stations.sort(key=lambda s: s["distance_km"])
    return {"stations": stations}


# ---------------------------------------------------------------------------
# EV trip planner
# ---------------------------------------------------------------------------

_KNOWN_DISTANCES: dict[tuple[str, str], int] = {
    ("Hyderabad", "Bengaluru"): 575,
    ("Bengaluru", "Hyderabad"): 575,
    ("Bangalore", "Mysore"): 150,
    ("Mysore", "Bangalore"): 150,
    ("Bengaluru", "Mysore"): 150,
    ("Mysore", "Bengaluru"): 150,
    ("Mumbai", "Pune"): 150,
    ("Pune", "Mumbai"): 150,
    ("Delhi-NCR", "Agra"): 210,
    ("Agra", "Delhi-NCR"): 210,
}

_DEFAULT_DISTANCE_KM = 350
_REALISTIC_RANGE_FACTOR = 0.80  # 80% of claimed range in Indian conditions

# Claimed ranges (km) by model_id
_MODEL_CLAIMED_RANGE: dict[str, int] = {
    "nexon_ev": 489,
    "curvv_ev": 585,
    "punch_ev": 421,
    "tiago_ev": 315,
    "tigor_ev": 315,
    "harrier_ev": 622,
}
_DEFAULT_CLAIMED_RANGE = 380


def _get_distance(origin: str, destination: str) -> int:
    key = (origin.strip().title(), destination.strip().title())
    # Try both orderings
    for o, d in [key, (key[1], key[0])]:
        for (ko, kd), dist in _KNOWN_DISTANCES.items():
            if o.lower() in ko.lower() and d.lower() in kd.lower():
                return dist
    return _DEFAULT_DISTANCE_KM


async def plan_ev_trip(
    model_id: str,
    variant: str | None,
    origin: str,
    destination: str,
    starting_soc: int | None = None,
) -> dict:
    """Trip plan with mandatory charging stops."""
    claimed_range = _MODEL_CLAIMED_RANGE.get(model_id, _DEFAULT_CLAIMED_RANGE)
    realistic_range = int(claimed_range * _REALISTIC_RANGE_FACTOR)
    soc_start = starting_soc if starting_soc is not None else 90
    distance_km = _get_distance(origin, destination)

    # Available range at start
    available_km = int(realistic_range * soc_start / 100)

    # Stop every (range * 0.7) km or when we can no longer reach destination
    stop_every_km = int(realistic_range * 0.7)
    stops = []
    km_remaining = distance_km
    km_from_origin = 0
    current_range_km = available_km

    while km_remaining > 0:
        if current_range_km >= km_remaining:
            break  # can reach destination without a stop

        # Drive stop_every_km or until range runs low
        drive_km = min(stop_every_km, current_range_km - 20)  # keep 20 km buffer
        km_from_origin += drive_km
        km_remaining -= drive_km
        current_range_km -= drive_km

        # Charge to 80% (45 min) or 100% if last stretch needs it
        needs_full = km_remaining > int(realistic_range * 0.8)
        charge_soc = 100 if needs_full else 80
        charge_minutes = 75 if needs_full else 45
        current_range_km = int(realistic_range * charge_soc / 100)
        final_soc_pct = charge_soc

        stop_seed = f"{model_id}{origin}{destination}{km_from_origin}"
        stop_name = f"Tata Power EZ - Stop {len(stops) + 1} (~{km_from_origin} km)"

        stops.append({
            "name": stop_name,
            "km_from_origin": km_from_origin,
            "charge_minutes": charge_minutes,
            "final_soc_pct": final_soc_pct,
            "operator": "Tata Power EZ",
        })

    # Time calculation
    avg_speed_kmh = 70
    driving_hr = round(distance_km / avg_speed_kmh, 1)
    charging_hr = round(sum(s["charge_minutes"] for s in stops) / 60, 1)
    total_trip_hr = round(driving_hr + charging_hr, 1)

    return {
        "model_id": model_id,
        "variant": variant,
        "origin": origin,
        "destination": destination,
        "distance_km": distance_km,
        "claimed_range_km": claimed_range,
        "realistic_range_km": realistic_range,
        "starting_soc_pct": soc_start,
        "stops": stops,
        "total_trip_hr": total_trip_hr,
        "driving_hr": driving_hr,
        "charging_hr": charging_hr,
    }


# ---------------------------------------------------------------------------
# Battery health (iRA telemetry mock)
# ---------------------------------------------------------------------------


async def get_battery_health(vin: str) -> dict:
    """Battery state of health — deterministic by VIN."""
    h = int(hashlib.md5(vin.encode()).hexdigest(), 16)  # noqa: S324

    soh_pct = 88 + (h % 8)  # 88-95
    cycle_count = 200 + (h % 1001)  # 200-1200
    thermal_states = ["optimal", "warm", "hot"]
    thermal_state = thermal_states[h % 3]
    last_synced = (datetime.now(timezone.utc) - timedelta(minutes=5)).isoformat()

    return {
        "vin": vin,
        "soh_pct": soh_pct,
        "cycle_count": cycle_count,
        "thermal_state": thermal_state,
        "last_synced": last_synced,
    }


# ---------------------------------------------------------------------------
# TCO comparison
# ---------------------------------------------------------------------------

_ELECTRICITY_PER_KWH_INR = 10
_EV_KM_PER_KWH = 6
_PETROL_PER_LITRE_INR = 105
_ICE_KM_PER_LITRE = 16
_EV_SERVICE_PER_YEAR = 6_000
_ICE_SERVICE_PER_YEAR = 12_000


async def get_tco_comparison(
    ev_model: str,
    ice_alternative: str,
    annual_km: int,
    years: int,
) -> dict:
    """Total cost of ownership comparison — EV vs ICE."""
    ev_fuel_yearly = int((annual_km / _EV_KM_PER_KWH) * _ELECTRICITY_PER_KWH_INR)
    ev_service_yearly = _EV_SERVICE_PER_YEAR
    ev_total_yearly = ev_fuel_yearly + ev_service_yearly
    ev_total = ev_total_yearly * years

    ice_fuel_yearly = int((annual_km / _ICE_KM_PER_LITRE) * _PETROL_PER_LITRE_INR)
    ice_service_yearly = _ICE_SERVICE_PER_YEAR
    ice_total_yearly = ice_fuel_yearly + ice_service_yearly
    ice_total = ice_total_yearly * years

    savings = ice_total - ev_total

    return {
        "ev_model": ev_model,
        "ice_alternative": ice_alternative,
        "years": years,
        "annual_km": annual_km,
        "assumptions": {
            "electricity_inr_per_kwh": _ELECTRICITY_PER_KWH_INR,
            "ev_km_per_kwh": _EV_KM_PER_KWH,
            "petrol_inr_per_litre": _PETROL_PER_LITRE_INR,
            "ice_km_per_litre": _ICE_KM_PER_LITRE,
        },
        "ev": {
            "fuel_inr_per_year": ev_fuel_yearly,
            "service_inr_per_year": ev_service_yearly,
            "total_inr_per_year": ev_total_yearly,
            "total_inr": ev_total,
        },
        "ice": {
            "fuel_inr_per_year": ice_fuel_yearly,
            "service_inr_per_year": ice_service_yearly,
            "total_inr_per_year": ice_total_yearly,
            "total_inr": ice_total,
        },
        "lifetime_savings_inr": savings,
    }


# ---------------------------------------------------------------------------
# Charger reservation
# ---------------------------------------------------------------------------


async def reserve_charger(
    charger_id: str,
    slot_start: str,
    slot_end: str,
    customer_phone: str,
) -> dict:
    """Reserve a Tata Power EZ slot. Reversible up to 30 min before slot."""
    from datetime import datetime as dt

    try:
        start_dt = dt.fromisoformat(slot_start.replace("Z", "+00:00"))
        reversible_until = (start_dt - timedelta(minutes=30)).isoformat()
    except ValueError:
        reversible_until = slot_start  # fallback

    return {
        "reservation_id": f"CHGR-{str(uuid4())[:8].upper()}",
        "charger_id": charger_id,
        "slot_start": slot_start,
        "slot_end": slot_end,
        "customer_phone": customer_phone,
        "status": "reserved",
        "reversible_until": reversible_until,
    }
