"""Tata RSA (Roadside Assistance) mock adapter.

No real HTTP. Deterministic from lat/lng hash + VIN.
Models the Tata RSA 1800-209-8282 fleet dispatch system.
"""

from __future__ import annotations

import hashlib
import math
from datetime import datetime, timedelta, timezone
from uuid import uuid4


_TECHNICIANS = [
    {"name": "Ravi Kumar", "phone": "+91 98765 00001"},
    {"name": "Suresh Naidu", "phone": "+91 98765 00002"},
    {"name": "Anand Pillai", "phone": "+91 98765 00003"},
    {"name": "Mehul Shah", "phone": "+91 98765 00004"},
    {"name": "Pradeep Rao", "phone": "+91 98765 00005"},
]


def _hash_int(seed: str, n: int) -> int:
    h = int(hashlib.md5(seed.encode()).hexdigest(), 16)  # noqa: S324
    return h % n


async def get_nearest_service_van(lat: float, lng: float) -> dict:
    """Return the nearest RSA van with ETA. Deterministic by lat/lng."""
    seed = f"{lat:.3f},{lng:.3f}"
    tech_idx = _hash_int(seed, len(_TECHNICIANS))
    technician = _TECHNICIANS[tech_idx]

    # ETA: 20-55 min
    eta_min = 20 + _hash_int(seed + "eta", 36)
    # Distance: 8-35 km
    dist_km = round(8 + _hash_int(seed + "dist", 28) * 0.9, 1)

    # Van offset from customer
    angle = _hash_int(seed + "angle", 360) * math.pi / 180
    van_lat = round(lat + (dist_km / 111) * math.cos(angle), 5)
    van_lng = round(lng + (dist_km / 111) * math.sin(angle), 5)

    van_id = f"TM-{4000 + _hash_int(seed + 'van', 6000)}"

    return {
        "van_id": van_id,
        "technician_name": technician["name"],
        "technician_phone": technician["phone"],
        "eta_minutes": eta_min,
        "lat": van_lat,
        "lng": van_lng,
        "distance_km": dist_km,
    }


async def dispatch_rsa(
    vin: str,
    location: str,
    nature: str,
    customer_phone: str,
    priority_dispatch: bool = False,
) -> dict:
    """Dispatch an RSA van. Reversible within 10 minutes.

    When priority_dispatch=True (Concierge Plus Gold/Platinum member), the ETA
    is reduced by 30% and the response includes a priority_dispatch flag.
    """
    dispatch_id = f"RSA-{str(uuid4())[:8].upper()}"
    reversible_until = (datetime.now(timezone.utc) + timedelta(minutes=10)).isoformat()

    # Infer van from VIN hash
    seed = f"{vin}{nature}"
    tech_idx = _hash_int(seed, len(_TECHNICIANS))
    technician = _TECHNICIANS[tech_idx]
    eta_min_base = 20 + _hash_int(seed + "eta", 36)

    # Plus priority: 30% faster
    if priority_dispatch:
        eta_min = max(5, int(eta_min_base * 0.70))
    else:
        eta_min = eta_min_base

    van_id = f"TM-{4000 + _hash_int(seed + 'van', 6000)}"

    return {
        "dispatch_id": dispatch_id,
        "van_id": van_id,
        "technician_name": technician["name"],
        "technician_phone": technician["phone"],
        "vin": vin,
        "location": location,
        "nature": nature,
        "customer_phone": customer_phone,
        "eta_minutes": eta_min,
        "eta_minutes_baseline": eta_min_base,
        "priority_dispatch": priority_dispatch,
        "status": "dispatched",
        "reversible_until": reversible_until,
        "helpline": "1800 209 8282",
    }


async def cancel_rsa_dispatch(dispatch_id: str) -> dict:
    """Cancel an RSA dispatch within the 10-minute window."""
    return {
        "dispatch_id": dispatch_id,
        "status": "cancelled",
        "cancelled_at": datetime.now(timezone.utc).isoformat(),
        "message": "RSA dispatch cancelled. The van has been recalled.",
    }
