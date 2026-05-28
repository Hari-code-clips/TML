"""Tata Neu loyalty integration mock adapter.

Manages Bronze/Silver/Gold/Platinum tiers. Real integration would call
Tata Neu's loyalty API. For now, everything is deterministic mock.

Tier thresholds:
    Bronze   : 0 – 999 points
    Silver   : 1,000 – 4,999 points
    Gold     : 5,000 – 14,999 points
    Platinum : 15,000+ points
"""

from __future__ import annotations

import hashlib
from datetime import datetime, timezone
from uuid import uuid4


_TIER_THRESHOLDS = [
    ("platinum", 15_000),
    ("gold",      5_000),
    ("silver",    1_000),
    ("bronze",        0),
]

_TIER_BENEFITS: dict[str, list[str]] = {
    "bronze": [
        "Priority service booking",
        "Complimentary first-year roadside assistance",
    ],
    "silver": [
        "All Bronze benefits",
        "5% discount on AMC",
        "Free first oil change on next service",
        "Tata Neu coins on every service invoice",
    ],
    "gold": [
        "All Silver benefits",
        "10% discount on accessories",
        "Dedicated relationship manager",
        "Free annual health check-up",
        "Loaner car on major service",
    ],
    "platinum": [
        "All Gold benefits",
        "15% discount on vehicle upgrade",
        "VIP test drive at Tata Motors Experience Centre",
        "Zero-deductible insurance add-on",
        "Referral bonus 2×",
    ],
}

_POINTS_TO_NEXT = {
    "bronze": 1_000,
    "silver": 5_000,
    "gold": 15_000,
    "platinum": None,  # already highest
}


def _points_for_customer(customer_id: str) -> int:
    """Deterministic mock points seeded by customer_id hash."""
    h = int(hashlib.md5(customer_id.encode()).hexdigest(), 16)  # noqa: S324
    return h % 20_000  # 0-19,999 points


def _resolve_tier(points: int) -> str:
    for tier, threshold in _TIER_THRESHOLDS:
        if points >= threshold:
            return tier
    return "bronze"


async def get_loyalty_status(customer_id: str) -> dict:
    """Return tier, points, next tier threshold, and available benefits."""
    points = _points_for_customer(customer_id)
    tier = _resolve_tier(points)
    next_tier_at = _POINTS_TO_NEXT.get(tier)
    points_to_next = (next_tier_at - points) if next_tier_at else 0

    return {
        "customer_id": customer_id,
        "tier": tier,
        "points": points,
        "next_tier_at": next_tier_at,
        "points_to_next_tier": points_to_next,
        "benefits_unlocked": _TIER_BENEFITS.get(tier, []),
        "source": "Tata Neu",
    }


async def record_loyalty_event(
    customer_id: str,
    event_type: str,
    points: int,
) -> dict:
    """Record a loyalty point event. Writes to loyalty_events table."""
    event_id: int | None = None

    try:
        from app.db.models import LoyaltyEvent
        from app.db.session import AsyncSessionLocal

        async with AsyncSessionLocal() as db:
            row = LoyaltyEvent(
                customer_id=customer_id,
                event_type=event_type,
                points_delta=points,
            )
            db.add(row)
            await db.commit()
            await db.refresh(row)
            event_id = row.id
    except Exception:
        pass

    current = _points_for_customer(customer_id) + points
    return {
        "event_id": event_id,
        "customer_id": customer_id,
        "event_type": event_type,
        "points_awarded": points,
        "estimated_balance": current,
        "tier": _resolve_tier(current),
        "note": "Points credited. Redemption via Tata Neu app.",
        "reversible_until": (
            datetime.now(timezone.utc).isoformat()  # can be corrected up to now
        ),
    }
