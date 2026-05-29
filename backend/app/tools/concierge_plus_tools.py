"""Concierge Plus tools — tier quotes, subscription, benefit redemption.

Registered tools:
  get_plus_tier_quote   — READ_ONLY
  subscribe_to_plus     — GATED
  redeem_plus_benefit   — REVERSIBLE
  get_my_plus_status    — READ_ONLY
  cancel_plus           — GATED
  pause_plus            — REVERSIBLE
"""

from __future__ import annotations

from typing import Literal

from pydantic import BaseModel, ConfigDict

from app.tools.registry import ReversibilityTag, Tool, register_tool


# ---------------------------------------------------------------------------
# Parameter models
# ---------------------------------------------------------------------------


class GetPlusTierQuoteParams(BaseModel):
    model_config = ConfigDict(extra="forbid")
    tier: Literal["silver", "gold", "platinum"] | None = None


class SubscribeToPlusParams(BaseModel):
    model_config = ConfigDict(extra="forbid")
    customer_id: str
    tier: Literal["silver", "gold", "platinum"]
    amount_paid_inr: int


class RedeemPlusBenefitParams(BaseModel):
    model_config = ConfigDict(extra="forbid")
    subscription_id: str
    benefit_type: Literal["rsa_dispatch", "loaner_day", "chauffeur_trip", "service_discount", "launch_preview"]
    ref_id: str | None = None
    meta: dict | None = None


class GetMyPlusStatusParams(BaseModel):
    model_config = ConfigDict(extra="forbid")
    customer_id: str


class CancelPlusParams(BaseModel):
    model_config = ConfigDict(extra="forbid")
    subscription_id: str
    reason: str


class PausePlusParams(BaseModel):
    model_config = ConfigDict(extra="forbid")
    subscription_id: str
    days: int


# ---------------------------------------------------------------------------
# Handlers
# ---------------------------------------------------------------------------


async def _handle_get_plus_tier_quote(
    tier: Literal["silver", "gold", "platinum"] | None = None,
) -> dict:
    from app.adapters.concierge_plus import get_tier_quote, get_all_tiers

    if tier:
        result = await get_tier_quote(tier)
        return {"tier": result}
    all_tiers = await get_all_tiers()
    return {"tiers": all_tiers}


async def _handle_subscribe_to_plus(
    customer_id: str,
    tier: str,
    amount_paid_inr: int,
) -> dict:
    from app.adapters.concierge_plus import create_subscription

    sub = await create_subscription(customer_id, tier, amount_paid_inr)
    return {
        "status": "subscribed",
        "subscription": sub,
        "message": f"Welcome to Tata Concierge Plus {tier.title()}! Your membership is now active.",
    }


async def _handle_redeem_plus_benefit(
    subscription_id: str,
    benefit_type: str,
    ref_id: str | None = None,
    meta: dict | None = None,
) -> dict:
    from app.adapters.concierge_plus import record_benefit_usage

    usage = await record_benefit_usage(subscription_id, benefit_type, ref_id, meta)
    return {"status": "redeemed", "usage": usage}


async def _handle_get_my_plus_status(customer_id: str) -> dict:
    from app.adapters.concierge_plus import get_subscription, get_remaining_benefits

    sub = await get_subscription(customer_id)
    if sub is None:
        return {"subscribed": False, "subscription": None, "remaining_benefits": None}

    remaining = await get_remaining_benefits(sub["id"])
    return {
        "subscribed": True,
        "subscription": sub,
        "remaining_benefits": remaining,
    }


async def _handle_cancel_plus(subscription_id: str, reason: str) -> dict:
    from app.adapters.concierge_plus import cancel_subscription

    result = await cancel_subscription(subscription_id, reason)
    return {"status": "cancelled", "subscription": result}


async def _handle_pause_plus(subscription_id: str, days: int) -> dict:
    from app.adapters.concierge_plus import pause_subscription

    result = await pause_subscription(subscription_id, days)
    return {"status": "paused", "subscription": result}


# ---------------------------------------------------------------------------
# Tool registrations
# ---------------------------------------------------------------------------

register_tool(Tool(
    name="get_plus_tier_quote",
    description=(
        "Fetch Tata Concierge Plus tier definitions and pricing. "
        "Pass tier='silver'|'gold'|'platinum' for a single tier, or omit to get all three. "
        "Returns benefit matrix, prices, and tier descriptions."
    ),
    parameters=GetPlusTierQuoteParams,
    reversibility=ReversibilityTag.READ_ONLY,
    handler=_handle_get_plus_tier_quote,
    owner_agent="concierge_plus",
))

register_tool(Tool(
    name="subscribe_to_plus",
    description=(
        "Subscribe the customer to a Tata Concierge Plus tier. "
        "GATED — requires explicit customer confirmation before charging. "
        "Cooling-off period: 30 days from subscription date."
    ),
    parameters=SubscribeToPlusParams,
    reversibility=ReversibilityTag.GATED,
    handler=_handle_subscribe_to_plus,
    owner_agent="concierge_plus",
))

register_tool(Tool(
    name="redeem_plus_benefit",
    description=(
        "Redeem a Concierge Plus benefit (loaner day, chauffeur trip, etc.). "
        "REVERSIBLE — records usage against the member's annual quota."
    ),
    parameters=RedeemPlusBenefitParams,
    reversibility=ReversibilityTag.REVERSIBLE,
    handler=_handle_redeem_plus_benefit,
    owner_agent="concierge_plus",
))

register_tool(Tool(
    name="get_my_plus_status",
    description=(
        "Get the customer's current Concierge Plus subscription status, "
        "remaining benefit quotas, and expiry date."
    ),
    parameters=GetMyPlusStatusParams,
    reversibility=ReversibilityTag.READ_ONLY,
    handler=_handle_get_my_plus_status,
    owner_agent="concierge_plus",
))

register_tool(Tool(
    name="cancel_plus",
    description=(
        "Cancel a Concierge Plus subscription. "
        "GATED — requires explicit customer confirmation. "
        "30-day cooling-off period applies."
    ),
    parameters=CancelPlusParams,
    reversibility=ReversibilityTag.GATED,
    handler=_handle_cancel_plus,
    owner_agent="concierge_plus",
))

register_tool(Tool(
    name="pause_plus",
    description=(
        "Pause a Concierge Plus subscription for up to 90 days per year. "
        "REVERSIBLE — subscription resumes automatically after the pause period."
    ),
    parameters=PausePlusParams,
    reversibility=ReversibilityTag.REVERSIBLE,
    handler=_handle_pause_plus,
    owner_agent="concierge_plus",
))
