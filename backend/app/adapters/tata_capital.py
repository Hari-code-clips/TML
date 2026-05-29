"""Tata Capital car-loan mock adapter.

No real HTTP. Deterministic calculations per the standard EMI formula.
Reversibility for apply_for_loan: reversible within 7 days.
"""

from __future__ import annotations

import math
from datetime import datetime, timedelta, timezone
from uuid import uuid4

from app.adapters._resilience import with_resilience


# Fixed rate for this build (matches AGENTS.md §3 sample turn: 8.85%)
_ANNUAL_RATE_PCT = 8.85
_MONTHLY_RATE = _ANNUAL_RATE_PCT / 12 / 100


def _emi(principal: int, monthly_rate: float, tenure_months: int) -> int:
    """Standard EMI formula: P*r*(1+r)^n / ((1+r)^n - 1). Rounds to int."""
    if monthly_rate == 0:
        return math.ceil(principal / tenure_months)
    r = monthly_rate
    n = tenure_months
    emi = principal * r * (1 + r) ** n / ((1 + r) ** n - 1)
    return round(emi)


@with_resilience(name="tata_capital.get_emi_quote")
async def get_emi_quote(
    on_road_inr: int,
    down_payment_inr: int,
    tenure_years: int,
) -> dict:
    """Tata Capital car loan EMI quote.

    Returns a dict with EMI, interest rate, total payable, etc.
    """
    principal = on_road_inr - down_payment_inr
    tenure_months = tenure_years * 12
    emi = _emi(principal, _MONTHLY_RATE, tenure_months)
    total_payable = emi * tenure_months + down_payment_inr
    total_interest = total_payable - on_road_inr

    return {
        "principal_inr": principal,
        "interest_rate_pct": _ANNUAL_RATE_PCT,
        "tenure_years": tenure_years,
        "tenure_months": tenure_months,
        "emi_inr": emi,
        "total_payable_inr": total_payable,
        "total_interest_inr": total_interest,
        "rate_type": "fixed",
        "lender": "Tata Capital",
    }


_CONDITION_FACTOR: dict[str, float] = {
    "excellent": 0.72,
    "good": 0.60,
    "fair": 0.48,
    "poor": 0.35,
}

# Rough base prices (INR) for common makes as reference
_MAKE_BASE_INR: dict[str, int] = {
    "honda": 900_000,
    "maruti": 700_000,
    "hyundai": 800_000,
    "toyota": 1_000_000,
    "ford": 850_000,
    "volkswagen": 1_100_000,
    "tata": 900_000,
    "mahindra": 950_000,
    "kia": 1_000_000,
    "skoda": 1_200_000,
}


async def get_exchange_valuation(
    make: str,
    model: str,
    year: int,
    kms: int,
    condition: str,
) -> dict:
    """Indicative exchange/trade-in valuation. Subject to physical evaluation."""
    import datetime as _dt

    current_year = _dt.datetime.now().year
    age_years = max(0, current_year - year)
    base = _MAKE_BASE_INR.get(make.lower(), 900_000)

    # Depreciation: ~15% first year, ~10% each subsequent year (simple model)
    depreciated = base * (0.85 ** min(age_years, 1)) * (0.90 ** max(0, age_years - 1))

    condition_factor = _CONDITION_FACTOR.get(condition.lower(), 0.55)

    # High km penalty: 0-30k no penalty, 30-80k 10%, 80k+ 20%
    km_factor = 1.0 if kms < 30_000 else (0.90 if kms < 80_000 else 0.80)

    midpoint = int(depreciated * condition_factor * km_factor)
    margin = int(midpoint * 0.08)  # ±8% range

    return {
        "make": make,
        "model": model,
        "year": year,
        "kms": kms,
        "condition": condition,
        "range_low_inr": max(0, midpoint - margin),
        "range_high_inr": midpoint + margin,
        "midpoint_inr": midpoint,
        "disclaimer": "Indicative valuation only. Subject to physical evaluation at a Tata authorised centre. Final offer may differ.",
        "lender": "Tata Capital",
    }


@with_resilience(
    name="tata_capital.apply_for_loan",
    # Loan submission is a write — be more conservative with retries.
    max_attempts=2,
    failure_threshold=3,
)
async def apply_for_loan(
    customer_id: str,
    on_road_inr: int,
    down_payment_inr: int,
    tenure_years: int,
) -> dict:
    """Start a Tata Capital loan application. Reversible within 7 days."""
    reversible_until = (
        datetime.now(timezone.utc) + timedelta(days=7)
    ).isoformat()

    return {
        "application_id": f"TC-{str(uuid4())[:8].upper()}",
        "customer_id": customer_id,
        "status": "submitted",
        "lender": "Tata Capital",
        "on_road_inr": on_road_inr,
        "down_payment_inr": down_payment_inr,
        "tenure_years": tenure_years,
        "reversible_until": reversible_until,
    }


# ---------------------------------------------------------------------------
# Phase D — Document Agent (KYC + loan application drafting)
# ---------------------------------------------------------------------------


async def submit_kyc(
    customer_id: str,
    doc_type: str,
    doc_url: str,
) -> dict:
    """Submit a KYC document. Reversible within 7 days."""
    reversible_until = (
        datetime.now(timezone.utc) + timedelta(days=7)
    ).isoformat()

    return {
        "kyc_submission_id": f"KYC-{str(uuid4())[:8].upper()}",
        "customer_id": customer_id,
        "doc_type": doc_type,
        "doc_url": doc_url,
        "status": "submitted",
        "verification_eta_hours": 4,
        "reversible_until": reversible_until,
        "lender": "Tata Capital",
    }


async def draft_loan_application(
    customer_id: str,
    model_id: str,
    variant: str,
    on_road_inr: int,
    down_payment_inr: int,
    tenure_years: int,
    employment_type: str = "salaried",
) -> dict:
    """Draft a Tata Capital loan application. Reversible within 7 days."""
    principal = on_road_inr - down_payment_inr
    emi = _emi(principal, _MONTHLY_RATE, tenure_years * 12)
    reversible_until = (
        datetime.now(timezone.utc) + timedelta(days=7)
    ).isoformat()

    return {
        "draft_id": f"DRAFT-{str(uuid4())[:8].upper()}",
        "customer_id": customer_id,
        "model_id": model_id,
        "variant": variant,
        "on_road_inr": on_road_inr,
        "down_payment_inr": down_payment_inr,
        "tenure_years": tenure_years,
        "employment_type": employment_type,
        "emi_inr": emi,
        "interest_rate_pct": _ANNUAL_RATE_PCT,
        "status": "draft",
        "reversible_until": reversible_until,
        "lender": "Tata Capital",
        "next_step": "Submit KYC documents to activate application",
    }


# ---------------------------------------------------------------------------
# Phase D — Upgrade Concierge
# ---------------------------------------------------------------------------


async def get_upgrade_offer(customer_id: str) -> dict:
    """Get upgrade offer combining exchange value + loyalty discount + recommendation."""
    import hashlib as _hashlib
    h = int(_hashlib.md5(customer_id.encode()).hexdigest(), 16)  # noqa: S324

    # Deterministic current vehicle
    models = ["nexon_ice", "tiago_ice", "punch_ice", "harrier_ice"]
    current_model = models[h % len(models)]

    # Deterministic recommended upgrade
    upgrades = {
        "tiago_ice": "nexon_ice",
        "punch_ice": "curvv_ev",
        "nexon_ice": "harrier_ev",
        "harrier_ice": "safari",
    }
    recommended = upgrades.get(current_model, "nexon_ev")

    # Pricing
    exchange_value = 300_000 + (h % 400_000)
    loyalty_discount = 25_000 if (h % 4) < 2 else 15_000
    recommended_price = 2_000_000 + (h % 1_000_000)
    effective_price = recommended_price - exchange_value - loyalty_discount

    return {
        "customer_id": customer_id,
        "current_vehicle": current_model,
        "recommended_upgrade": recommended,
        "exchange_value_inr": exchange_value,
        "loyalty_discount_inr": loyalty_discount,
        "new_vehicle_price_inr": recommended_price,
        "effective_price_inr": effective_price,
        "total_savings_inr": exchange_value + loyalty_discount,
        "emi_estimate_inr": _emi(effective_price, _MONTHLY_RATE, 60),
        "offer_valid_days": 30,
        "lender": "Tata Capital",
    }
