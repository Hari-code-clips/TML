"""Finance tools — EMI, insurance, exchange valuation, loan application, binder.

Wires the 5 finance tools to app/adapters/tata_capital.py + tata_aig.py.
Registered at import time.
"""

from __future__ import annotations

from typing import Any

from pydantic import BaseModel, ConfigDict

from app.tools.registry import ReversibilityTag, Tool, register_tool


# ---------------------------------------------------------------------------
# Parameter models
# ---------------------------------------------------------------------------


class GetEmiQuoteParams(BaseModel):
    model_config = ConfigDict(extra="forbid")
    on_road_inr: int
    down_payment_inr: int
    tenure_years: int


class GetInsuranceQuoteParams(BaseModel):
    model_config = ConfigDict(extra="forbid")
    model_id: str
    variant: str | None = None
    city: str
    plan_type: str = "comprehensive"
    add_ons: list[str] = []


class GetExchangeValuationParams(BaseModel):
    model_config = ConfigDict(extra="forbid")
    make: str
    model: str
    year: int
    kms: int
    condition: str  # "excellent" | "good" | "fair" | "poor"


class ApplyForLoanParams(BaseModel):
    model_config = ConfigDict(extra="forbid")
    customer_id: str
    on_road_inr: int
    down_payment_inr: int
    tenure_years: int


class GetInsuranceBinderParams(BaseModel):
    model_config = ConfigDict(extra="forbid")
    customer_id: str
    quote_id: str


# ---------------------------------------------------------------------------
# Handlers
# ---------------------------------------------------------------------------


async def _handle_get_emi_quote(
    on_road_inr: int,
    down_payment_inr: int,
    tenure_years: int,
) -> dict:
    from app.adapters.tata_capital import get_emi_quote
    return await get_emi_quote(on_road_inr, down_payment_inr, tenure_years)


async def _handle_get_insurance_quote(
    model_id: str,
    variant: str | None = None,
    city: str = "Bengaluru",
    plan_type: str = "comprehensive",
    add_ons: list[str] | None = None,
) -> dict:
    from app.adapters.tata_aig import get_insurance_quote
    return await get_insurance_quote(model_id, variant, city, plan_type, add_ons or [])


async def _handle_get_exchange_valuation(
    make: str,
    model: str,
    year: int,
    kms: int,
    condition: str,
) -> dict:
    from app.adapters.tata_capital import get_exchange_valuation
    return await get_exchange_valuation(make, model, year, kms, condition)


async def _handle_apply_for_loan(
    customer_id: str,
    on_road_inr: int,
    down_payment_inr: int,
    tenure_years: int,
) -> dict:
    from app.adapters.tata_capital import apply_for_loan
    return await apply_for_loan(customer_id, on_road_inr, down_payment_inr, tenure_years)


async def _handle_get_insurance_binder(
    customer_id: str,
    quote_id: str,
) -> dict:
    from app.adapters.tata_aig import get_insurance_binder
    return await get_insurance_binder(customer_id, quote_id)


# ---------------------------------------------------------------------------
# Tool registrations
# ---------------------------------------------------------------------------

register_tool(Tool(
    name="get_emi_quote",
    description=(
        "Compute an EMI quote via Tata Capital for a given on-road price, "
        "down payment, and tenure. Returns EMI, interest rate, total payable."
    ),
    parameters=GetEmiQuoteParams,
    reversibility=ReversibilityTag.READ_ONLY,
    handler=_handle_get_emi_quote,
    owner_agent="finance",
))

register_tool(Tool(
    name="get_insurance_quote",
    description=(
        "Get a comprehensive insurance quote from Tata AIG for a Tata model. "
        "Returns IDV, base premium, add-on costs, total premium."
    ),
    parameters=GetInsuranceQuoteParams,
    reversibility=ReversibilityTag.READ_ONLY,
    handler=_handle_get_insurance_quote,
    owner_agent="finance",
))

register_tool(Tool(
    name="get_exchange_valuation",
    description=(
        "Get an indicative exchange/trade-in valuation for an existing vehicle. "
        "Always note 'subject to physical evaluation'."
    ),
    parameters=GetExchangeValuationParams,
    reversibility=ReversibilityTag.READ_ONLY,
    handler=_handle_get_exchange_valuation,
    owner_agent="finance",
))

register_tool(Tool(
    name="apply_for_loan",
    description=(
        "Start a Tata Capital car loan application. "
        "Reversible within 7 days of submission."
    ),
    parameters=ApplyForLoanParams,
    reversibility=ReversibilityTag.REVERSIBLE,
    handler=_handle_apply_for_loan,
    owner_agent="finance",
))

register_tool(Tool(
    name="get_insurance_binder",
    description=(
        "Generate a Tata AIG insurance binder PDF for a quoted policy. "
        "Reversible until payment is made."
    ),
    parameters=GetInsuranceBinderParams,
    reversibility=ReversibilityTag.REVERSIBLE,
    handler=_handle_get_insurance_binder,
    owner_agent="finance",
))
