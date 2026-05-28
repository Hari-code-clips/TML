"""Subscription sub-agent output schema."""

from __future__ import annotations

from typing import Literal

from pydantic import BaseModel


class SubscriptionQuote(BaseModel):
    model_id: str
    variant: str | None = None
    color: str | None = None
    city: str
    tenure_months: int
    monthly_inr: int
    breakdown: dict
    inclusive_km_per_year: int = 24_000
    excess_km_inr: float = 4.5
    provider: str = "Orix"


class TenureComparison(BaseModel):
    model_id: str
    city: str
    tenures: dict  # "18" | "24" | "36" -> quote dict


class SubscriptionStructured(BaseModel):
    quote: SubscriptionQuote | None = None
    compare_tenures: TenureComparison | None = None
    contract_draft: dict | None = None
    visual_hint: Literal["subscription_quote"] = "subscription_quote"
