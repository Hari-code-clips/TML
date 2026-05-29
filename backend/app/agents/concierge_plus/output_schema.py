"""ConciergePlus sub-agent output schema."""

from __future__ import annotations

from typing import Literal

from pydantic import BaseModel


class TierRow(BaseModel):
    tier: str
    display_name: str
    price_inr: int
    price_label: str
    tagline: str
    benefits: list[dict]
    is_recommended: bool = False


class SubscriptionState(BaseModel):
    id: str
    tier: str
    display_name: str
    status: str
    started_at: str
    expires_at: str
    amount_paid_inr: int
    loaner_days_remaining: int = 0
    chauffeur_trips_remaining: int = 0
    service_discount_pct: int = 0
    free_rsa: bool = False


class ConciergePlusStructured(BaseModel):
    # Tier comparison table (3 rows; always populated)
    tier_comparison: list[TierRow] = []
    # Current subscription state (None if not a member)
    my_subscription: SubscriptionState | None = None
    # Remaining benefits (populated when subscription exists)
    remaining_benefits: dict = {}
    # Tier recommended for this customer
    recommended_tier: str | None = None
    # Visual hint for frontend renderer
    visual_hint: Literal["concierge_plus_tiers", "concierge_plus_status", "none"] = "concierge_plus_tiers"
