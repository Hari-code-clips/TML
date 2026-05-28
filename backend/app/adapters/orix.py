"""Orix subscription mock adapter.

Tata Motors subscription partner covering 5 cities.
No real HTTP — all values are deterministic from lookup tables.
"""

from __future__ import annotations

from datetime import datetime, timedelta, timezone
from uuid import uuid4

_SUPPORTED_CITIES = ["Bengaluru", "Mumbai", "Delhi-NCR", "Hyderabad", "Pune"]

# Base monthly subscription by model bucket (24-month baseline)
_MODEL_BUCKET: dict[str, str] = {
    "tiago_ice": "entry",
    "tiago_ev": "entry",
    "tigor_ice": "entry",
    "tigor_ev": "entry",
    "punch_ice": "entry",
    "punch_ev": "entry",
    "altroz": "mid",
    "nexon_ice": "mid",
    "nexon_ev": "mid",
    "curvv_ice": "mid",
    "curvv_ev": "mid",
    "harrier_ice": "premium",
    "harrier_ev": "premium",
    "safari": "premium",
    "sierra": "premium",
    "xpres": "entry",
}

# Base monthly in INR at 24-month tenure (inclusive of all components)
_BUCKET_BASE_MONTHLY: dict[str, int] = {
    "entry": 26_000,
    "mid": 42_000,
    "premium": 58_000,
}

# Tenure multipliers
_TENURE_FACTOR: dict[int, float] = {
    18: 1.12,
    24: 1.00,
    36: 0.92,
}

# Breakdown ratios (sum ~1.0 of monthly_inr)
_BREAKDOWN_RATIOS = {
    "vehicle_ratio": 0.72,
    "insurance_ratio": 0.12,
    "maintenance_ratio": 0.08,
    "road_tax_ratio": 0.05,
    "rsa_ratio": 0.03,
}


def _monthly_for(model_id: str, tenure_months: int) -> int:
    bucket = _MODEL_BUCKET.get(model_id, "mid")
    base = _BUCKET_BASE_MONTHLY[bucket]
    factor = _TENURE_FACTOR.get(tenure_months, 1.00)
    return round(base * factor / 100) * 100  # round to nearest ₹100


async def get_subscription_quote(
    model_id: str,
    variant: str | None,
    color: str | None,
    city: str,
    tenure_months: int,
) -> dict:
    """Orix monthly subscription quote. Returns error dict for unsupported cities."""
    if city not in _SUPPORTED_CITIES:
        return {
            "error": "city_unsupported",
            "supported_cities": _SUPPORTED_CITIES,
        }

    monthly = _monthly_for(model_id, tenure_months)

    breakdown = {
        "vehicle_inr": round(monthly * _BREAKDOWN_RATIOS["vehicle_ratio"]),
        "insurance_inr": round(monthly * _BREAKDOWN_RATIOS["insurance_ratio"]),
        "maintenance_inr": round(monthly * _BREAKDOWN_RATIOS["maintenance_ratio"]),
        "road_tax_inr": round(monthly * _BREAKDOWN_RATIOS["road_tax_ratio"]),
        "rsa_inr": round(monthly * _BREAKDOWN_RATIOS["rsa_ratio"]),
    }

    return {
        "model_id": model_id,
        "variant": variant,
        "color": color,
        "city": city,
        "tenure_months": tenure_months,
        "monthly_inr": monthly,
        "breakdown": breakdown,
        "inclusive_km_per_year": 24_000,
        "excess_km_inr": 4.5,
        "provider": "Orix",
    }


async def draft_subscription_contract(
    customer_id: str,
    model_id: str,
    variant: str | None,
    color: str | None,
    city: str,
    tenure_months: int,
) -> dict:
    """Draft a subscription contract PDF. (Gated tool — M2 handler only.)"""
    monthly = _monthly_for(model_id, tenure_months)
    contract_id = f"ORIX-{str(uuid4())[:8].upper()}"

    return {
        "contract_id": contract_id,
        "pdf_url": f"s3://orix-contracts/{contract_id}.pdf",
        "customer_id": customer_id,
        "model_id": model_id,
        "variant": variant,
        "color": color,
        "city": city,
        "tenure_months": tenure_months,
        "monthly_inr": monthly,
        "status": "drafted",
        "provider": "Orix",
    }


async def compare_subscription_tenures(
    model_id: str,
    variant: str | None,
    color: str | None,
    city: str,
) -> dict:
    """Returns 18/24/36-month side-by-side comparison."""
    if city not in _SUPPORTED_CITIES:
        return {
            "error": "city_unsupported",
            "supported_cities": _SUPPORTED_CITIES,
        }

    tenures = {}
    for t in [18, 24, 36]:
        result = await get_subscription_quote(model_id, variant, color, city, t)
        tenures[str(t)] = result

    return {
        "model_id": model_id,
        "variant": variant,
        "city": city,
        "tenures": tenures,
        "note": "All prices all-inclusive. 24,000 km/year. Excess at ₹4.50/km.",
        "provider": "Orix",
    }
