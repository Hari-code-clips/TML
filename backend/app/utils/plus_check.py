"""Concierge Plus tier check utility.

Used by all agents that apply Plus-member benefits. Returns the customer's
active Plus tier or None, without raising exceptions.
"""

from __future__ import annotations


async def get_customer_plus_tier(customer_id: str | None) -> str | None:
    """Return 'silver' | 'gold' | 'platinum' or None if not subscribed.

    Never raises — returns None on any error so agents degrade gracefully.
    """
    if not customer_id:
        return None

    try:
        from app.adapters.concierge_plus import get_subscription

        sub = await get_subscription(customer_id)
        if sub is None:
            return None
        if sub.get("status") not in ("active", "paused"):
            return None
        tier = sub.get("tier")
        if tier in ("silver", "gold", "platinum"):
            return tier
        return None
    except Exception:
        return None


def is_priority_tier(tier: str | None) -> bool:
    """True for gold or platinum (both get priority dispatch and pre-approved loaners)."""
    return tier in ("gold", "platinum")
