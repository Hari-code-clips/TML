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
