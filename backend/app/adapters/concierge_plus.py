"""Tata Concierge Plus adapter — single source of truth for tier definitions
and all subscription CRUD operations.

All tier pricing and benefit data lives here. The frontend reads it via
GET /api/plus/tiers so there is exactly one copy.
"""

from __future__ import annotations

from datetime import datetime, timedelta, timezone
from typing import Any

# ---------------------------------------------------------------------------
# Tier definitions — SINGLE SOURCE OF TRUTH
# ---------------------------------------------------------------------------

TIER_DEFINITIONS: dict[str, dict[str, Any]] = {
    "silver": {
        "tier": "silver",
        "display_name": "Silver",
        "price_inr": 4999,
        "price_label": "4,999",
        "tagline": "Priority access to every Tata service.",
        "color_accent": "silver",
        "benefits": [
            {"key": "priority_rsa_dispatch",    "label": "Priority RSA dispatch (skip queue)",     "included": True,   "value": None},
            {"key": "service_discount_pct",      "label": "5% off authorised-service bills",         "included": True,   "value": 5},
            {"key": "loaner_days",               "label": "2 complimentary loaner days / year",      "included": True,   "value": 2},
            {"key": "priority_concierge",        "label": "Priority concierge routing",              "included": True,   "value": None},
            {"key": "free_rsa",                  "label": "Free RSA (unlimited)",                    "included": False,  "value": None},
            {"key": "annual_maintenance_check",  "label": "Free annual maintenance check",           "included": False,  "value": None},
            {"key": "ev_charger_survey",         "label": "Free Tata Power EZ home charger survey",  "included": False,  "value": None},
            {"key": "ev_health_report",          "label": "Quarterly EV health report",              "included": False,  "value": None},
            {"key": "chauffeur_trips",           "label": "4 free chauffeur trips / year (city)",    "included": False,  "value": None},
            {"key": "first_year_insurance",      "label": "Free first-year insurance on next buy",   "included": False,  "value": None},
            {"key": "launch_preview",            "label": "Exclusive launch previews 14 days early", "included": False,  "value": None},
            {"key": "dedicated_concierge",       "label": "Dedicated concierge contact",             "included": False,  "value": None},
            {"key": "deep_clean",                "label": "Free annual deep clean + sanitization",   "included": False,  "value": None},
        ],
    },
    "gold": {
        "tier": "gold",
        "display_name": "Gold",
        "price_inr": 14999,
        "price_label": "14,999",
        "tagline": "All Silver benefits, plus free RSA and EV perks.",
        "color_accent": "gold",
        "benefits": [
            {"key": "priority_rsa_dispatch",    "label": "Priority RSA dispatch (skip queue)",     "included": True,   "value": None},
            {"key": "service_discount_pct",      "label": "15% off authorised-service bills",       "included": True,   "value": 15},
            {"key": "loaner_days",               "label": "10 complimentary loaner days / year",    "included": True,   "value": 10},
            {"key": "priority_concierge",        "label": "Priority concierge routing",             "included": True,   "value": None},
            {"key": "free_rsa",                  "label": "Free RSA (unlimited)",                   "included": True,   "value": None},
            {"key": "annual_maintenance_check",  "label": "Free annual maintenance check",          "included": True,   "value": None},
            {"key": "ev_charger_survey",         "label": "Free Tata Power EZ home charger survey", "included": True,   "value": None},
            {"key": "ev_health_report",          "label": "Quarterly EV health report",             "included": True,   "value": None},
            {"key": "chauffeur_trips",           "label": "4 free chauffeur trips / year (city)",   "included": False,  "value": None},
            {"key": "first_year_insurance",      "label": "Free first-year insurance on next buy",  "included": False,  "value": None},
            {"key": "launch_preview",            "label": "Exclusive launch previews 14 days early","included": False,  "value": None},
            {"key": "dedicated_concierge",       "label": "Dedicated concierge contact",            "included": False,  "value": None},
            {"key": "deep_clean",                "label": "Free annual deep clean + sanitization",  "included": False,  "value": None},
        ],
    },
    "platinum": {
        "tier": "platinum",
        "display_name": "Platinum",
        "price_inr": 39999,
        "price_label": "39,999",
        "tagline": "The complete ownership experience — nothing held back.",
        "color_accent": "cyan",
        "benefits": [
            {"key": "priority_rsa_dispatch",    "label": "Priority RSA dispatch (skip queue)",     "included": True,  "value": None},
            {"key": "service_discount_pct",      "label": "25% off authorised-service bills",       "included": True,  "value": 25},
            {"key": "loaner_days",               "label": "30 complimentary loaner days / year",    "included": True,  "value": 30},
            {"key": "priority_concierge",        "label": "Priority concierge routing",             "included": True,  "value": None},
            {"key": "free_rsa",                  "label": "Free RSA (unlimited)",                   "included": True,  "value": None},
            {"key": "annual_maintenance_check",  "label": "Free annual maintenance check",          "included": True,  "value": None},
            {"key": "ev_charger_survey",         "label": "Free Tata Power EZ home charger survey", "included": True,  "value": None},
            {"key": "ev_health_report",          "label": "Quarterly EV health report",             "included": True,  "value": None},
            {"key": "chauffeur_trips",           "label": "4 free chauffeur trips / year (city)",   "included": True,  "value": 4},
            {"key": "first_year_insurance",      "label": "Free first-year insurance on next buy",  "included": True,  "value": None},
            {"key": "launch_preview",            "label": "Exclusive launch previews 14 days early","included": True,  "value": None},
            {"key": "dedicated_concierge",       "label": "Dedicated concierge contact",            "included": True,  "value": None},
            {"key": "deep_clean",                "label": "Free annual deep clean + sanitization",  "included": True,  "value": None},
        ],
    },
}

# Benefit limits per tier (for remaining-benefits calculation)
_LIMITS: dict[str, dict[str, int]] = {
    "silver":   {"loaner_days": 2,  "chauffeur_trips": 0},
    "gold":     {"loaner_days": 10, "chauffeur_trips": 0},
    "platinum": {"loaner_days": 30, "chauffeur_trips": 4},
}

_DISCOUNT: dict[str, int] = {"silver": 5, "gold": 15, "platinum": 25}


# ---------------------------------------------------------------------------
# Public functions
# ---------------------------------------------------------------------------


async def get_tier_quote(tier: str) -> dict:
    """Return the tier definition dict for a given tier name."""
    if tier not in TIER_DEFINITIONS:
        raise ValueError(f"Unknown tier: {tier!r}. Must be one of: silver, gold, platinum.")
    return TIER_DEFINITIONS[tier]


async def get_all_tiers() -> list[dict]:
    """Return all tier definitions in display order: silver, gold, platinum."""
    return [TIER_DEFINITIONS["silver"], TIER_DEFINITIONS["gold"], TIER_DEFINITIONS["platinum"]]


async def get_subscription(customer_id: str) -> dict | None:
    """Return the customer's current active subscription or None."""
    try:
        from sqlalchemy import select
        from app.db.models import ConciergePlusSubscription
        from app.db.session import AsyncSessionLocal

        async with AsyncSessionLocal() as session:
            result = await session.execute(
                select(ConciergePlusSubscription)
                .where(
                    ConciergePlusSubscription.customer_id == customer_id,
                    ConciergePlusSubscription.status.in_(["active", "paused"]),
                )
                .order_by(ConciergePlusSubscription.created_at.desc())
                .limit(1)
            )
            row = result.scalar_one_or_none()
            if row is None:
                return None
            return _serialize_subscription(row)
    except Exception:
        return None


async def create_subscription(
    customer_id: str,
    tier: str,
    amount_paid_inr: int,
) -> dict:
    """Create a new Concierge Plus subscription, expiring in 365 days."""
    if tier not in TIER_DEFINITIONS:
        raise ValueError(f"Unknown tier: {tier!r}")

    now = datetime.now(timezone.utc)
    expires_at = now + timedelta(days=365)

    try:
        from app.db.models import ConciergePlusSubscription
        from app.db.session import AsyncSessionLocal

        async with AsyncSessionLocal() as session:
            row = ConciergePlusSubscription(
                customer_id=customer_id,
                tier=tier,
                status="active",
                started_at=now,
                expires_at=expires_at,
                amount_paid_inr=amount_paid_inr,
            )
            session.add(row)
            await session.commit()
            await session.refresh(row)
            return _serialize_subscription(row)
    except Exception:
        # Fallback mock for environments without Postgres
        return {
            "id": f"cps-mock-{customer_id[:8]}",
            "customer_id": customer_id,
            "tier": tier,
            "status": "active",
            "started_at": now.isoformat(),
            "expires_at": expires_at.isoformat(),
            "paused_until": None,
            "amount_paid_inr": amount_paid_inr,
            "cancellation_reason": None,
        }


async def record_benefit_usage(
    subscription_id: str,
    benefit_type: str,
    ref_id: str | None = None,
    meta: dict | None = None,
) -> dict:
    """Record a benefit redemption event."""
    now = datetime.now(timezone.utc)

    try:
        from app.db.models import ConciergePlusBenefitUsage
        from app.db.session import AsyncSessionLocal

        async with AsyncSessionLocal() as session:
            row = ConciergePlusBenefitUsage(
                subscription_id=subscription_id,
                benefit_type=benefit_type,
                used_at=now,
                ref_id=ref_id,
                meta=meta,
            )
            session.add(row)
            await session.commit()
            return {
                "id": row.id,
                "subscription_id": subscription_id,
                "benefit_type": benefit_type,
                "used_at": now.isoformat(),
                "ref_id": ref_id,
                "meta": meta,
            }
    except Exception:
        return {
            "id": 0,
            "subscription_id": subscription_id,
            "benefit_type": benefit_type,
            "used_at": now.isoformat(),
            "ref_id": ref_id,
            "meta": meta,
        }


async def get_remaining_benefits(subscription_id: str) -> dict:
    """Compute remaining benefit entitlements for the subscription."""
    try:
        from sqlalchemy import select, func as sa_func
        from app.db.models import ConciergePlusSubscription, ConciergePlusBenefitUsage
        from app.db.session import AsyncSessionLocal

        async with AsyncSessionLocal() as session:
            sub_result = await session.execute(
                select(ConciergePlusSubscription).where(
                    ConciergePlusSubscription.id == subscription_id
                )
            )
            sub = sub_result.scalar_one_or_none()
            if sub is None:
                return {"error": "subscription_not_found"}

            tier = sub.tier
            limits = _LIMITS.get(tier, {"loaner_days": 0, "chauffeur_trips": 0})

            # Count usage per benefit type
            usage_result = await session.execute(
                select(
                    ConciergePlusBenefitUsage.benefit_type,
                    sa_func.count().label("count"),
                )
                .where(ConciergePlusBenefitUsage.subscription_id == subscription_id)
                .group_by(ConciergePlusBenefitUsage.benefit_type)
            )
            usage_map: dict[str, int] = {row.benefit_type: row.count for row in usage_result}

            loaner_used = usage_map.get("loaner_day", 0)
            chauffeur_used = usage_map.get("chauffeur_trip", 0)

            return {
                "subscription_id": subscription_id,
                "tier": tier,
                "loaner_days_total": limits["loaner_days"],
                "loaner_days_used": loaner_used,
                "loaner_days_remaining": max(0, limits["loaner_days"] - loaner_used),
                "chauffeur_trips_total": limits["chauffeur_trips"],
                "chauffeur_trips_used": chauffeur_used,
                "chauffeur_trips_remaining": max(0, limits["chauffeur_trips"] - chauffeur_used),
                "service_discount_pct": _DISCOUNT.get(tier, 0),
                "free_rsa": tier in ("gold", "platinum"),
                "priority_routing": True,
            }
    except Exception:
        return {
            "subscription_id": subscription_id,
            "tier": "unknown",
            "loaner_days_remaining": 0,
            "chauffeur_trips_remaining": 0,
            "service_discount_pct": 0,
            "free_rsa": False,
            "priority_routing": False,
        }


async def cancel_subscription(subscription_id: str, reason: str) -> dict:
    """Cancel a Concierge Plus subscription."""
    try:
        from sqlalchemy import select
        from app.db.models import ConciergePlusSubscription
        from app.db.session import AsyncSessionLocal

        async with AsyncSessionLocal() as session:
            result = await session.execute(
                select(ConciergePlusSubscription).where(
                    ConciergePlusSubscription.id == subscription_id
                )
            )
            row = result.scalar_one_or_none()
            if row is None:
                return {"error": "subscription_not_found"}
            row.status = "cancelled"
            row.cancellation_reason = reason
            await session.commit()
            return _serialize_subscription(row)
    except Exception:
        return {"subscription_id": subscription_id, "status": "cancelled", "reason": reason}


async def pause_subscription(subscription_id: str, days: int) -> dict:
    """Pause a Concierge Plus subscription for up to 90 days/year."""
    if days > 90:
        raise ValueError("Maximum pause duration is 90 days per year.")

    paused_until = datetime.now(timezone.utc) + timedelta(days=days)

    try:
        from sqlalchemy import select
        from app.db.models import ConciergePlusSubscription
        from app.db.session import AsyncSessionLocal

        async with AsyncSessionLocal() as session:
            result = await session.execute(
                select(ConciergePlusSubscription).where(
                    ConciergePlusSubscription.id == subscription_id
                )
            )
            row = result.scalar_one_or_none()
            if row is None:
                return {"error": "subscription_not_found"}
            row.status = "paused"
            row.paused_until = paused_until
            await session.commit()
            return _serialize_subscription(row)
    except Exception:
        return {
            "subscription_id": subscription_id,
            "status": "paused",
            "paused_until": paused_until.isoformat(),
        }


# ---------------------------------------------------------------------------
# Private helpers
# ---------------------------------------------------------------------------


def _serialize_subscription(row: Any) -> dict:
    return {
        "id": row.id,
        "customer_id": row.customer_id,
        "tier": row.tier,
        "status": row.status,
        "started_at": row.started_at.isoformat() if row.started_at else None,
        "expires_at": row.expires_at.isoformat() if row.expires_at else None,
        "paused_until": row.paused_until.isoformat() if row.paused_until else None,
        "amount_paid_inr": row.amount_paid_inr,
        "cancellation_reason": row.cancellation_reason,
    }
