"""Subscription tools — Orix subscription quote, tenure comparison, contract drafting.

Registered at import time.
"""

from __future__ import annotations

from pydantic import BaseModel, ConfigDict

from app.tools.registry import ReversibilityTag, Tool, register_tool


# ---------------------------------------------------------------------------
# Parameter models
# ---------------------------------------------------------------------------


class GetSubscriptionQuoteParams(BaseModel):
    model_config = ConfigDict(extra="forbid")
    model_id: str
    variant: str | None = None
    color: str | None = None
    city: str
    tenure_months: int = 24


class CompareSubscriptionTenuresParams(BaseModel):
    model_config = ConfigDict(extra="forbid")
    model_id: str
    variant: str | None = None
    color: str | None = None
    city: str


class DraftSubscriptionContractParams(BaseModel):
    model_config = ConfigDict(extra="forbid")
    customer_id: str
    model_id: str
    variant: str | None = None
    color: str | None = None
    city: str
    tenure_months: int


# ---------------------------------------------------------------------------
# Handlers
# ---------------------------------------------------------------------------


async def _handle_get_subscription_quote(
    model_id: str,
    variant: str | None = None,
    color: str | None = None,
    city: str = "Bengaluru",
    tenure_months: int = 24,
) -> dict:
    from app.adapters.orix import get_subscription_quote
    return await get_subscription_quote(model_id, variant, color, city, tenure_months)


async def _handle_compare_subscription_tenures(
    model_id: str,
    variant: str | None = None,
    color: str | None = None,
    city: str = "Bengaluru",
) -> dict:
    from app.adapters.orix import compare_subscription_tenures
    return await compare_subscription_tenures(model_id, variant, color, city)


async def _handle_draft_subscription_contract(
    customer_id: str,
    model_id: str,
    variant: str | None = None,
    color: str | None = None,
    city: str = "Bengaluru",
    tenure_months: int = 24,
) -> dict:
    from app.adapters.orix import draft_subscription_contract
    return await draft_subscription_contract(
        customer_id, model_id, variant, color, city, tenure_months
    )


# ---------------------------------------------------------------------------
# Tool registrations
# ---------------------------------------------------------------------------

register_tool(Tool(
    name="get_subscription_quote",
    description=(
        "Get an Orix all-inclusive monthly subscription quote for a Tata vehicle. "
        "Includes vehicle, insurance, maintenance, road tax, roadside. 24,000 km/year."
    ),
    parameters=GetSubscriptionQuoteParams,
    reversibility=ReversibilityTag.READ_ONLY,
    handler=_handle_get_subscription_quote,
    owner_agent="subscription",
))

register_tool(Tool(
    name="compare_subscription_tenures",
    description=(
        "Compare 18, 24, and 36-month Orix subscription options side-by-side "
        "for a given Tata model and city."
    ),
    parameters=CompareSubscriptionTenuresParams,
    reversibility=ReversibilityTag.READ_ONLY,
    handler=_handle_compare_subscription_tenures,
    owner_agent="subscription",
))

register_tool(Tool(
    name="draft_subscription_contract",
    description=(
        "Draft an Orix subscription contract PDF for a customer. "
        "Requires explicit customer confirmation (GATED). "
        "Customer must confirm before this tool executes."
    ),
    parameters=DraftSubscriptionContractParams,
    reversibility=ReversibilityTag.GATED,
    handler=_handle_draft_subscription_contract,
    owner_agent="subscription",
))
