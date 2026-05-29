"""Concierge Plus API routes.

GET  /api/plus/tiers        — all tier definitions (public)
GET  /api/plus/me           — authenticated customer's current subscription + remaining benefits
POST /api/plus/subscribe    — subscribe (GATED via agent tool — this is a direct shortcut for admin)
"""

from __future__ import annotations

from fastapi import APIRouter, Depends, HTTPException

from app.auth.dependencies import get_current_customer
from app.db.models import Customer

router = APIRouter(tags=["plus"])


@router.get("/plus/tiers")
async def get_plus_tiers() -> dict:
    """Return all three tier definitions. Public endpoint — no auth required."""
    from app.adapters.concierge_plus import get_all_tiers

    tiers = await get_all_tiers()
    return {"tiers": tiers}


@router.get("/plus/me")
async def get_my_plus_subscription(
    current_customer: Customer = Depends(get_current_customer),
) -> dict:
    """Return the authenticated customer's current Plus subscription + remaining benefits."""
    from app.adapters.concierge_plus import get_subscription, get_remaining_benefits

    sub = await get_subscription(current_customer.id)
    if sub is None:
        return {"subscribed": False, "tier": None, "status": None, "expires_at": None, "remaining_benefits": None}

    remaining = await get_remaining_benefits(sub["id"])
    return {
        "subscribed": True,
        "tier": sub["tier"],
        "status": sub["status"],
        "started_at": sub["started_at"],
        "expires_at": sub["expires_at"],
        "amount_paid_inr": sub["amount_paid_inr"],
        "remaining_benefits": remaining,
    }
