"""Integration tests for app/profile/store.py.

Tests get_or_create and update_lifecycle_stage at the integration level
(real Postgres via AsyncSessionLocal). Tests that require DB access
gracefully skip when the DB is unreachable rather than failing.

Note on event-loop isolation: pytest-asyncio runs each test in its own event
loop. The global SQLAlchemy asyncpg engine reuses pool connections. To avoid
stale-connection skips between tests, we forcibly dispose the engine pool in
a sync fixture that runs before EACH test. This is safe for a test-only pattern.
"""

from __future__ import annotations

import pytest
import uuid

from sqlalchemy import text


pytestmark = pytest.mark.asyncio


# ---------------------------------------------------------------------------
# Fixture: dispose the engine pool before each test so each test
# gets a fresh connection on its own event loop.
# ---------------------------------------------------------------------------

@pytest.fixture(autouse=True)
def reset_engine_pool():
    """Dispose the global engine pool synchronously before each test.

    This prevents asyncpg futures from a previous test's event loop
    causing 'Future attached to a different loop' errors on the next test.
    """
    try:
        from app.db.session import engine
        # dispose() is sync; it drains the pool without closing the engine
        engine.sync_engine.dispose()
    except Exception:
        pass
    yield


# ---------------------------------------------------------------------------
# DB availability check (called inside each test, not at module level)
# ---------------------------------------------------------------------------

async def _require_db() -> None:
    """Raise pytest.skip if the database is not reachable."""
    try:
        from app.db.session import AsyncSessionLocal
        async with AsyncSessionLocal() as s:
            await s.execute(text("SELECT 1"))
    except Exception as exc:
        pytest.skip(f"Database not available: {exc}")


# ---------------------------------------------------------------------------
# Fixture: unique customer_id per test run to avoid collisions
# ---------------------------------------------------------------------------

@pytest.fixture
def customer_id() -> str:
    return f"test-profile-{uuid.uuid4().hex[:8]}"


# ---------------------------------------------------------------------------
# Helpers
# ---------------------------------------------------------------------------

async def _ensure_customer(customer_id: str) -> None:
    """Insert a minimal Customer row so the FK constraint is satisfied."""
    from app.db.models import Customer
    from app.db.session import AsyncSessionLocal
    from sqlalchemy.dialects.postgresql import insert as pg_insert

    async with AsyncSessionLocal() as session:
        stmt = (
            pg_insert(Customer)
            .values(
                id=customer_id,
                name="Test User",
                phone=f"+91-{uuid.uuid4().hex[:10]}",
            )
            .on_conflict_do_nothing(index_elements=["id"])
        )
        await session.execute(stmt)
        await session.commit()


# ---------------------------------------------------------------------------
# Tests
# ---------------------------------------------------------------------------

class TestGetOrCreate:
    async def test_creates_profile_with_defaults(self, customer_id: str):
        await _require_db()
        await _ensure_customer(customer_id)

        from app.profile.store import get_or_create
        profile = await get_or_create(customer_id)

        assert profile["customer_id"] == customer_id
        assert profile["lifecycle_stage"] == "prospect"
        assert isinstance(profile["life_events"], list)
        assert profile["referrals_made"] == 0

    async def test_idempotent_second_call(self, customer_id: str):
        await _require_db()
        await _ensure_customer(customer_id)

        from app.profile.store import get_or_create
        first = await get_or_create(customer_id)
        second = await get_or_create(customer_id)

        assert first["customer_id"] == second["customer_id"]
        assert first["lifecycle_stage"] == second["lifecycle_stage"]


class TestUpdateLifecycleStage:
    async def test_updates_stage_to_buyer(self, customer_id: str):
        await _require_db()
        await _ensure_customer(customer_id)

        from app.profile.store import get_or_create, update_lifecycle_stage
        await get_or_create(customer_id)
        await update_lifecycle_stage(customer_id, "buyer")
        profile = await get_or_create(customer_id)

        assert profile["lifecycle_stage"] == "buyer"

    async def test_rejects_invalid_stage(self, customer_id: str):
        from app.profile.store import update_lifecycle_stage

        with pytest.raises(ValueError, match="Invalid lifecycle stage"):
            await update_lifecycle_stage(customer_id, "villain")

    async def test_all_valid_stages_accepted(self, customer_id: str):
        await _require_db()
        await _ensure_customer(customer_id)

        from app.profile.store import get_or_create, update_lifecycle_stage
        await get_or_create(customer_id)

        for stage in ["prospect", "buyer", "owner", "loyalist"]:
            await update_lifecycle_stage(customer_id, stage)
            profile = await get_or_create(customer_id)
            assert profile["lifecycle_stage"] == stage
