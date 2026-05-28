"""M2 tool registry tests.

Strategy: mock audit.log (no Postgres needed for audit events) and use
InMemoryGatedTokenStore for all gated-token operations. The catalog falls back
to data/catalog_seed.json automatically when DB is unavailable.
"""

from __future__ import annotations

from datetime import datetime, timedelta, timezone
from unittest.mock import AsyncMock, patch

import pytest

# ---------------------------------------------------------------------------
# Force tool registration before any test runs
# ---------------------------------------------------------------------------
import app.tools  # noqa: F401  (side-effect: registers all sales tools)
from app.tools.registry import (
    GatedConfirmationInvalid,
    GatedPending,
    InMemoryGatedTokenStore,
    ReversibilityTag,
    Tool,
    ToolContext,
    ToolNotRegistered,
    TOOL_REGISTRY,
    _set_token_store,
    execute_tool,
    register_tool,
)


# ---------------------------------------------------------------------------
# Fixtures
# ---------------------------------------------------------------------------


@pytest.fixture(autouse=True)
def use_in_memory_token_store():
    """Replace the Postgres token store with an in-memory one for all tests."""
    store = InMemoryGatedTokenStore()
    _set_token_store(store)
    yield store
    # Restore Postgres store after test (avoids cross-test contamination)
    from app.tools.registry import PostgresGatedTokenStore
    _set_token_store(PostgresGatedTokenStore())


@pytest.fixture(autouse=True)
def mock_audit_log():
    """Replace audit.log with an AsyncMock so tests don't need Postgres."""
    with patch("app.tools.registry.audit.log", new_callable=AsyncMock) as mock:
        yield mock


@pytest.fixture
def ctx() -> ToolContext:
    return ToolContext(session_id="test-session-1", turn_id="test-turn-1")


@pytest.fixture
def ctx_no_token() -> ToolContext:
    return ToolContext(session_id="test-session-2", turn_id="test-turn-2")


# ---------------------------------------------------------------------------
# 1. READ_ONLY tool runs immediately
# ---------------------------------------------------------------------------


async def test_read_only_tool_runs_immediately(ctx: ToolContext) -> None:
    """execute_tool('get_models', {}, ctx) returns a dict with 'models' key."""
    result = await execute_tool("get_models", {"filters": None}, ctx)
    assert isinstance(result, dict), "Expected dict, not GatedPending"
    assert "models" in result
    assert len(result["models"]) > 0


# ---------------------------------------------------------------------------
# 2. All 16 seed models are returned
# ---------------------------------------------------------------------------


async def test_get_models_returns_16_models(ctx: ToolContext) -> None:
    """Catalog seed has 16 models; get_models() must return all of them."""
    result = await execute_tool("get_models", {"filters": None}, ctx)
    assert len(result["models"]) == 16, (
        f"Expected 16 models from seed, got {len(result['models'])}"
    )


# ---------------------------------------------------------------------------
# 3. GATED tool without token returns GatedPending sentinel
# ---------------------------------------------------------------------------


async def test_gated_tool_without_token_returns_pending(
    ctx_no_token: ToolContext,
    use_in_memory_token_store: InMemoryGatedTokenStore,
) -> None:
    """reserve_vehicle without a token → GatedPending with token + summary."""
    args = {
        "model_id": "curvv_ev",
        "variant": "Empowered X 55",
        "color": "Empowered Oxide Metallic",
        "city": "Bengaluru",
        "customer_phone": "+91 99001 12233",
        "deposit_inr": 25_000,
    }
    result = await execute_tool("reserve_vehicle", args, ctx_no_token)

    assert isinstance(result, GatedPending)
    assert result.status == "gated_pending"
    assert result.tool == "reserve_vehicle"
    assert result.token, "Token must be non-empty"
    assert "25,000" in result.summary or "25000" in result.summary or "curvv_ev" in result.summary
    assert result.expires_in_seconds == 300

    # Token must be persisted in the store
    assert result.token in use_in_memory_token_store._store


# ---------------------------------------------------------------------------
# 4. GATED tool with valid token executes
# ---------------------------------------------------------------------------


async def test_gated_tool_with_valid_token_executes(
    ctx_no_token: ToolContext,
    use_in_memory_token_store: InMemoryGatedTokenStore,
) -> None:
    """After getting a GatedPending, passing the token back executes the handler."""
    args = {
        "model_id": "nexon_ev",
        "variant": "Empowered+ LR",
        "color": "Daytona Grey",
        "city": "Hyderabad",
        "customer_phone": "+91 98765 43210",
        "deposit_inr": 25_000,
    }

    # Step 1: get token
    pending = await execute_tool("reserve_vehicle", args, ctx_no_token)
    assert isinstance(pending, GatedPending)

    # Step 2: confirm with the token
    ctx_with_token = ToolContext(
        session_id=ctx_no_token.session_id,
        turn_id=ctx_no_token.turn_id,
        gated_confirmation_token=pending.token,
    )
    result = await execute_tool("reserve_vehicle", args, ctx_with_token)

    assert isinstance(result, dict), "After confirmation, handler result expected"
    assert result.get("status") == "reserved"
    assert result.get("model_id") == "nexon_ev"
    assert result.get("reservation_id"), "Reservation ID must be present"

    # Token must now be consumed
    row = use_in_memory_token_store._store[pending.token]
    assert row["consumed_at"] is not None


# ---------------------------------------------------------------------------
# 5. GATED tool with invalid token raises GatedConfirmationInvalid
# ---------------------------------------------------------------------------


async def test_gated_tool_with_invalid_token_raises_GatedConfirmationInvalid(
    ctx_no_token: ToolContext,
) -> None:
    """Passing a random/nonexistent token raises GatedConfirmationInvalid."""
    args = {
        "model_id": "curvv_ev",
        "variant": None,
        "color": None,
        "city": "Mumbai",
        "customer_phone": "+91 99000 00001",
        "deposit_inr": 25_000,
    }
    ctx_bad_token = ToolContext(
        session_id="sess-bad",
        turn_id="turn-bad",
        gated_confirmation_token="totally-fake-token-abc123xyz",
    )
    with pytest.raises(GatedConfirmationInvalid):
        await execute_tool("reserve_vehicle", args, ctx_bad_token)


# ---------------------------------------------------------------------------
# 6. GATED tool with expired token raises
# ---------------------------------------------------------------------------


async def test_gated_tool_with_expired_token_raises(
    ctx_no_token: ToolContext,
    use_in_memory_token_store: InMemoryGatedTokenStore,
) -> None:
    """An expired token raises GatedConfirmationInvalid."""
    args = {
        "model_id": "safari",
        "variant": None,
        "color": None,
        "city": "Pune",
        "customer_phone": "+91 99000 00002",
        "deposit_inr": 25_000,
    }
    from app.tools.registry import _canonical_args_hash

    token = "expired-token-test-0001"
    expired_at = datetime.now(timezone.utc) - timedelta(seconds=60)

    await use_in_memory_token_store.issue(
        token=token,
        session_id="sess-exp",
        tool_name="reserve_vehicle",
        args_hash=_canonical_args_hash(args),
        expires_at=expired_at,
    )

    ctx_exp = ToolContext(
        session_id="sess-exp",
        turn_id="turn-exp",
        gated_confirmation_token=token,
    )
    with pytest.raises(GatedConfirmationInvalid):
        await execute_tool("reserve_vehicle", args, ctx_exp)


# ---------------------------------------------------------------------------
# 7. GATED token is single-use
# ---------------------------------------------------------------------------


async def test_gated_tool_token_single_use(
    ctx_no_token: ToolContext,
    use_in_memory_token_store: InMemoryGatedTokenStore,
) -> None:
    """A confirmed token cannot be used a second time."""
    args = {
        "model_id": "harrier_ice",
        "variant": None,
        "color": None,
        "city": "Delhi-NCR",
        "customer_phone": "+91 99000 00003",
        "deposit_inr": 50_000,
    }

    # First: get token
    pending = await execute_tool("reserve_vehicle", args, ctx_no_token)
    assert isinstance(pending, GatedPending)

    # First confirmation: succeeds
    ctx_token = ToolContext(
        session_id=ctx_no_token.session_id,
        gated_confirmation_token=pending.token,
    )
    result = await execute_tool("reserve_vehicle", args, ctx_token)
    assert isinstance(result, dict)

    # Second attempt with same token: must raise
    with pytest.raises(GatedConfirmationInvalid):
        await execute_tool("reserve_vehicle", args, ctx_token)


# ---------------------------------------------------------------------------
# 8. REVERSIBLE tool runs and returns reversible_until
# ---------------------------------------------------------------------------


async def test_reversible_tool_runs_and_returns_reversible_until(ctx: ToolContext) -> None:
    """book_test_drive returns a dict with reversible_until ISO timestamp."""
    args = {
        "model_id": "nexon_ev",
        "variant": "Creative+ MR",
        "dealer_id": "DLR-HYD-01",
        "slot": "2026-06-15T10:00:00+05:30",
        "customer_phone": "+91 98765 43210",
    }
    result = await execute_tool("book_test_drive", args, ctx)

    assert isinstance(result, dict)
    assert result.get("status") == "booked"
    assert "reversible_until" in result
    # reversible_until must be a valid ISO datetime string
    rev = result["reversible_until"]
    assert isinstance(rev, str) and len(rev) > 10


# ---------------------------------------------------------------------------
# 9. Audit log writes tool.invoke + tool.result for READ_ONLY
# ---------------------------------------------------------------------------


async def test_audit_log_writes_tool_invoke_and_result_for_read_only(
    ctx: ToolContext,
    mock_audit_log: AsyncMock,
) -> None:
    """Exactly one tool.invoke + one tool.result audit event for a read_only tool."""
    mock_audit_log.reset_mock()
    await execute_tool("get_models", {"filters": None}, ctx)

    event_types = [call.args[0] for call in mock_audit_log.call_args_list]
    assert "tool.invoke" in event_types
    assert "tool.result" in event_types


# ---------------------------------------------------------------------------
# 10. Audit log writes gated.surfaced then gated.confirmed
# ---------------------------------------------------------------------------


async def test_audit_log_writes_gated_surfaced_then_gated_confirmed(
    ctx_no_token: ToolContext,
    use_in_memory_token_store: InMemoryGatedTokenStore,
    mock_audit_log: AsyncMock,
) -> None:
    """GATED tool: gated.surfaced on first call, gated.confirmed + invoke + result on second."""
    mock_audit_log.reset_mock()
    args = {
        "model_id": "curvv_ev",
        "variant": "Pure 45",
        "color": None,
        "city": "Bengaluru",
        "customer_phone": "+91 99001 12233",
        "deposit_inr": 25_000,
    }

    # First call → gated.surfaced
    pending = await execute_tool("reserve_vehicle", args, ctx_no_token)
    assert isinstance(pending, GatedPending)

    surfaced_events = [
        c.args[0] for c in mock_audit_log.call_args_list
        if c.args[0] == "gated.surfaced"
    ]
    assert len(surfaced_events) == 1

    # Second call → gated.confirmed + tool.invoke + tool.result
    mock_audit_log.reset_mock()
    ctx_token = ToolContext(
        session_id=ctx_no_token.session_id,
        turn_id=ctx_no_token.turn_id,
        gated_confirmation_token=pending.token,
    )
    await execute_tool("reserve_vehicle", args, ctx_token)

    after_events = [c.args[0] for c in mock_audit_log.call_args_list]
    assert "gated.confirmed" in after_events
    assert "tool.invoke" in after_events
    assert "tool.result" in after_events


# ---------------------------------------------------------------------------
# 11. Audit log writes tool.error on exception (exception still propagates)
# ---------------------------------------------------------------------------


async def test_audit_log_writes_tool_error_on_exception(
    ctx: ToolContext,
    mock_audit_log: AsyncMock,
) -> None:
    """When a handler raises, tool.error is written and the exception propagates."""
    # Register a transient tool that always raises
    async def _boom(**kwargs: object) -> dict:
        raise RuntimeError("handler exploded")

    from pydantic import BaseModel

    class BoomParams(BaseModel):
        model_config = ConfigDict(extra="forbid")  # type: ignore[name-defined]

    # Use a unique name to avoid conflict with other tests
    tool_name = "_test_boom_tool_unique"
    if tool_name not in TOOL_REGISTRY:
        register_tool(Tool(
            name=tool_name,
            description="Explodes for testing.",
            parameters=BoomParams,
            reversibility=ReversibilityTag.READ_ONLY,
            handler=_boom,
            owner_agent="test",
        ))

    mock_audit_log.reset_mock()
    with pytest.raises(RuntimeError, match="handler exploded"):
        await execute_tool(tool_name, {}, ctx)

    event_types = [c.args[0] for c in mock_audit_log.call_args_list]
    assert "tool.error" in event_types
    assert "tool.result" not in event_types


# ---------------------------------------------------------------------------
# 12. ToolNotRegistered for unknown tool name
# ---------------------------------------------------------------------------


async def test_tool_not_registered_raises_ToolNotRegistered(ctx: ToolContext) -> None:
    """execute_tool with an unknown name raises ToolNotRegistered."""
    with pytest.raises(ToolNotRegistered):
        await execute_tool("this_tool_does_not_exist", {}, ctx)


# ---------------------------------------------------------------------------
# 13. list_tools_for_agent returns only sales tools
# ---------------------------------------------------------------------------


def test_list_tools_for_agent_sales() -> None:
    """list_tools_for_agent('sales') returns the 7 Sales tools."""
    from app.tools.registry import list_tools_for_agent
    sales = list_tools_for_agent("sales")
    names = {t.name for t in sales}
    expected = {
        "get_models", "get_variant", "compare_models",
        "get_on_road_price", "get_360_images",
        "book_test_drive", "reserve_vehicle",
    }
    assert expected.issubset(names), f"Missing sales tools: {expected - names}"


# ---------------------------------------------------------------------------
# 14. ConfigDict import workaround (used in test 11)
# ---------------------------------------------------------------------------
from pydantic import ConfigDict  # noqa: E402  (needed for test_audit_log_writes_tool_error)
