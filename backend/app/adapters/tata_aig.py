"""Tata AIG General Insurance mock adapter.

No real HTTP. Deterministic calculations based on model IDV and add-ons.
"""

from __future__ import annotations

from datetime import datetime, timedelta, timezone
from uuid import uuid4

from app.adapters._resilience import with_resilience

# Per-model IDV (90% of assumed on-road). Default ₹15L for unknown models.
_MODEL_ON_ROAD_INR: dict[str, int] = {
    "tiago_ice": 700_000,
    "tiago_ev": 950_000,
    "tigor_ice": 800_000,
    "tigor_ev": 1_500_000,
    "altroz": 900_000,
    "punch_ice": 750_000,
    "punch_ev": 1_200_000,
    "nexon_ice": 1_050_000,
    "nexon_ev": 1_900_000,
    "curvv_ice": 1_300_000,
    "curvv_ev": 2_200_000,
    "harrier_ice": 2_100_000,
    "harrier_ev": 2_800_000,
    "safari": 2_200_000,
    "sierra": 1_600_000,
    "xpres": 700_000,
}

_ADD_ON_PRICES: dict[str, int] = {
    "zero_dep": 2_500,
    "engine_protect": 1_500,
    "rsa": 500,
}

_BASE_PREMIUM_RATE = 0.025  # 2.5% of IDV per year


@with_resilience(name="tata_aig.get_insurance_quote")
async def get_insurance_quote(
    model_id: str,
    variant: str | None,
    city: str,
    plan_type: str,
    add_ons: list[str],
) -> dict:
    """Tata AIG comprehensive insurance quote."""
    assumed_on_road = _MODEL_ON_ROAD_INR.get(model_id, 1_500_000)
    idv = int(assumed_on_road * 0.9)
    base_premium = int(idv * _BASE_PREMIUM_RATE)

    selected_add_ons = []
    for ao in add_ons:
        if ao in _ADD_ON_PRICES:
            selected_add_ons.append({"name": ao, "price_inr": _ADD_ON_PRICES[ao]})

    total_premium = base_premium + sum(a["price_inr"] for a in selected_add_ons)
    valid_until = (datetime.now(timezone.utc) + timedelta(days=30)).isoformat()

    return {
        "model_id": model_id,
        "variant": variant,
        "city": city,
        "plan_type": plan_type,
        "idv_inr": idv,
        "base_premium_inr": base_premium,
        "add_ons": selected_add_ons,
        "total_premium_inr": total_premium,
        "insurer": "Tata AIG",
        "quote_id": str(uuid4()),
        "valid_until": valid_until,
    }


async def get_insurance_binder(customer_id: str, quote_id: str) -> dict:
    """Generate a Tata AIG PDF binder. Reversible until payment."""
    reversible_until = (datetime.now(timezone.utc) + timedelta(hours=24)).isoformat()
    binder_id = f"BINDER-{str(uuid4())[:8].upper()}"

    return {
        "binder_id": binder_id,
        "pdf_url": f"s3://tata-aig-binders/{binder_id}.pdf",
        "quote_id": quote_id,
        "customer_id": customer_id,
        "status": "drafted",
        "reversible_until": reversible_until,
    }


# ---------------------------------------------------------------------------
# Phase D — FNOL (First Notice of Loss) for accident claims
# ---------------------------------------------------------------------------


async def file_fnol(
    customer_id: str,
    accident_details: dict,
) -> dict:
    """File a First Notice of Loss with Tata AIG.

    Gated — requires customer confirmation before filing.
    """
    incident_id = f"FNOL-{str(uuid4())[:8].upper()}"
    filed_at = datetime.now(timezone.utc).isoformat()

    return {
        "incident_id": incident_id,
        "customer_id": customer_id,
        "status": "filed",
        "filed_at": filed_at,
        "claim_ref": f"TG{str(uuid4()).replace('-', '')[:10].upper()}",
        "accident_details": accident_details,
        "helpline": "1800 266 7780",
        "survey_eta_hours": 24,
        "note": "Surveyor will contact you within 24 hours. Keep vehicle at incident location if possible.",
        "insurer": "Tata AIG",
    }
