"""Customer profile store — thin async accessors over the customer_profiles table.

Design doc §4.2. One record per customer_id. All mutations are upsert-safe.

Public API:
    get_or_create(customer_id)               -> dict  (the profile row as a dict)
    update_lifecycle_stage(customer_id, stage) -> None
    append_life_event(customer_id, event)    -> None
    record_preference(customer_id, key, value) -> None
"""

from __future__ import annotations

from datetime import datetime, timezone
from typing import Any

from sqlalchemy import select, text, update
from sqlalchemy.dialects.postgresql import insert

from app.db.models import CustomerProfile
from app.db.session import AsyncSessionLocal

_VALID_LIFECYCLE_STAGES = frozenset({
    "prospect", "buyer", "owner", "loyalist",
})


def _profile_to_dict(row: CustomerProfile) -> dict:
    return {
        "customer_id": row.customer_id,
        "lifecycle_stage": row.lifecycle_stage,
        "lifestyle": row.lifestyle,
        "financial_profile": row.financial_profile,
        "life_events": row.life_events or [],
        "loyalty_tier": row.loyalty_tier,
        "referrals_made": row.referrals_made,
        "referral_code": row.referral_code,
        "preferred_channel": row.preferred_channel,
        "last_active_at": row.last_active_at.isoformat() if row.last_active_at else None,
        "memory": row.memory or [],
        "updated_at": row.updated_at.isoformat() if row.updated_at else None,
    }


async def get_or_create(customer_id: str) -> dict:
    """Return the profile for customer_id, creating it if absent.

    The default lifecycle_stage is 'prospect'.
    """
    async with AsyncSessionLocal() as session:
        row: CustomerProfile | None = await session.scalar(
            select(CustomerProfile).where(
                CustomerProfile.customer_id == customer_id
            )
        )
        if row is not None:
            return _profile_to_dict(row)

        # Create with defaults
        stmt = (
            insert(CustomerProfile)
            .values(
                customer_id=customer_id,
                lifecycle_stage="prospect",
                life_events=[],
                memory=[],
                referrals_made=0,
                last_active_at=datetime.now(timezone.utc),
                updated_at=datetime.now(timezone.utc),
            )
            .on_conflict_do_nothing(index_elements=["customer_id"])
            .returning(CustomerProfile)
        )
        result = await session.execute(stmt)
        await session.commit()

        # Re-fetch after upsert (handles concurrent race where do_nothing triggered)
        row = await session.scalar(
            select(CustomerProfile).where(
                CustomerProfile.customer_id == customer_id
            )
        )
        if row is None:
            raise RuntimeError(
                f"CustomerProfile for {customer_id!r} could not be created."
            )
        return _profile_to_dict(row)


async def update_lifecycle_stage(customer_id: str, stage: str) -> None:
    """Set the lifecycle_stage. Stage must be one of the valid values.

    Valid: prospect | buyer | owner | loyalist
    """
    if stage not in _VALID_LIFECYCLE_STAGES:
        raise ValueError(
            f"Invalid lifecycle stage {stage!r}. "
            f"Must be one of {sorted(_VALID_LIFECYCLE_STAGES)}."
        )
    async with AsyncSessionLocal() as session:
        await session.execute(
            update(CustomerProfile)
            .where(CustomerProfile.customer_id == customer_id)
            .values(
                lifecycle_stage=stage,
                updated_at=datetime.now(timezone.utc),
            )
        )
        await session.commit()


async def append_life_event(customer_id: str, event: dict) -> None:
    """Append an event dict to the life_events JSONB array.

    event should contain at minimum: {type, date, details}.
    The function performs a safe array-append via Postgres JSONB concatenation.
    If no row exists yet, it is created first.
    """
    await get_or_create(customer_id)

    async with AsyncSessionLocal() as session:
        await session.execute(
            text(
                """
                UPDATE customer_profiles
                SET life_events = COALESCE(life_events, '[]'::jsonb) || :event::jsonb,
                    updated_at  = NOW()
                WHERE customer_id = :cid
                """
            ),
            {"cid": customer_id, "event": _json_dumps(event)},
        )
        await session.commit()


async def record_preference(customer_id: str, key: str, value: Any) -> None:
    """Set a key-value preference inside the lifestyle JSONB column.

    Creates the lifestyle object if absent.
    """
    await get_or_create(customer_id)

    async with AsyncSessionLocal() as session:
        await session.execute(
            text(
                """
                UPDATE customer_profiles
                SET lifestyle  = COALESCE(lifestyle, '{}'::jsonb) ||
                                 jsonb_build_object(:key, :value::jsonb),
                    updated_at = NOW()
                WHERE customer_id = :cid
                """
            ),
            {
                "cid": customer_id,
                "key": key,
                "value": _json_dumps(value),
            },
        )
        await session.commit()


# ---------------------------------------------------------------------------
# Internal helpers
# ---------------------------------------------------------------------------


def _json_dumps(obj: Any) -> str:
    """Serialize a Python object to a JSON string."""
    import json
    return json.dumps(obj, default=str)
