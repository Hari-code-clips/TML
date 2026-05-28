"""Finance sub-agent output schema."""

from __future__ import annotations

from typing import Literal

from pydantic import BaseModel


class EmiQuote(BaseModel):
    emi_inr: int
    rate_pct: float
    tenure_years: int
    total_payable: int
    lender: str
    rate_type: str = "fixed"


class InsuranceQuote(BaseModel):
    idv_inr: int
    premium_inr: int
    add_ons: list[dict]
    insurer: str
    quote_id: str | None = None


class ExchangeValuation(BaseModel):
    range_low_inr: int
    range_high_inr: int
    condition: str
    make: str
    model: str
    year: int
    disclaimer: str = "Subject to physical evaluation at a Tata authorised centre."


class FinanceStructured(BaseModel):
    emi_quote: EmiQuote | None = None
    insurance_quote: InsuranceQuote | None = None
    exchange_valuation: ExchangeValuation | None = None
    visual_hint: Literal[
        "emi_panel", "insurance_panel", "exchange_panel", "finance_triple"
    ] = "emi_panel"
