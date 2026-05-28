"""Tata AMC (Annual Maintenance Contract) mock adapter.

Provides warranty status checks and AMC extension quotes.
Real integration would call Tata Motors DIAL/DMS system.
"""

from __future__ import annotations

import hashlib
from datetime import date, timedelta


# AMC pricing by contract duration (years) and vehicle segment
_AMC_PRICES: dict[str, dict[int, int]] = {
    "compact": {1: 7_500, 2: 14_000, 3: 18_500},
    "suv":     {1: 9_000, 2: 17_000, 3: 22_000},
    "premium": {1: 12_000, 2: 22_000, 3: 29_000},
    "ev":      {1: 8_000, 2: 15_000, 3: 19_500},
}

_MODEL_SEGMENT: dict[str, str] = {
    "tiago_ev": "ev",
    "tigor_ev": "ev",
    "punch_ev": "ev",
    "nexon_ev": "ev",
    "curvv_ev": "ev",
    "harrier_ev": "ev",
    "tiago_ice": "compact",
    "tigor_ice": "compact",
    "punch_ice": "compact",
    "altroz": "compact",
    "nexon_ice": "suv",
    "curvv_ice": "suv",
    "harrier_ice": "premium",
    "safari": "premium",
}


def _warranty_expiry_from_vin(vin: str) -> date:
    """Deterministic warranty expiry — 3 years from a hash-seeded purchase date."""
    h = int(hashlib.md5(vin.encode()).hexdigest(), 16)  # noqa: S324
    # Purchase date: 0-5 years ago from today
    days_since_purchase = h % (5 * 365)
    purchase_date = date.today() - timedelta(days=days_since_purchase)
    return purchase_date + timedelta(days=3 * 365)


async def get_warranty_status(vin: str) -> dict:
    """Return remaining warranty details for a VIN."""
    expiry = _warranty_expiry_from_vin(vin)
    today = date.today()
    days_remaining = (expiry - today).days

    # Derive model from VIN for context
    model_id = "nexon_ev" if "EV" in vin.upper() else "nexon_ice"
    segment = _MODEL_SEGMENT.get(model_id, "suv")

    return {
        "vin": vin,
        "warranty_until": expiry.isoformat(),
        "days_remaining": max(0, days_remaining),
        "status": "active" if days_remaining > 0 else "expired",
        "coverage": "3-year / unlimited km — Tata Motors standard warranty",
        "model_segment": segment,
    }


async def quote_amc_extension(vin: str, years: int) -> dict:
    """Quote an AMC extension for the given VIN and duration."""
    if years not in (1, 2, 3):
        return {"error": "invalid_duration", "message": "AMC available for 1, 2, or 3 years only."}

    expiry = _warranty_expiry_from_vin(vin)
    today = date.today()
    days_remaining = (expiry - today).days

    # Segment based on VIN heuristic
    h = int(hashlib.md5(vin.encode()).hexdigest(), 16)  # noqa: S324
    segments = list(_AMC_PRICES.keys())
    segment = segments[h % len(segments)]

    price = _AMC_PRICES[segment][years]
    amc_starts = expiry if days_remaining > 0 else today

    return {
        "vin": vin,
        "amc_duration_years": years,
        "amc_starts": amc_starts.isoformat(),
        "amc_ends": (amc_starts + timedelta(days=years * 365)).isoformat(),
        "price_inr": price,
        "segment": segment,
        "coverage": (
            "Unlimited visits · Genuine parts · Free labour · 24/7 RSA · "
            "Pan-India dealer network (3,000+ centres)"
        ),
        "valid_for_days": 30,
        "lender": "Tata Motors AMC",
    }
