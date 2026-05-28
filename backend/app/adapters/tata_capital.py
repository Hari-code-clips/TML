"""Tata Capital car-loan mock adapter.

No real HTTP. Deterministic calculations per the standard EMI formula.
Reversibility for apply_for_loan: reversible within 7 days.
"""

from __future__ import annotations

import math
from datetime import datetime, timedelta, timezone
from uuid import uuid4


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
