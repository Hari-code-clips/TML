"""Phase C outcome capture tests.

Tests per C.6:
  - gated confirmed → outcome row exists (outcome_type=gated_confirmed)
  - gated cancelled → outcome row exists (outcome_type=gated_cancelled)
  - sub-agent timeout → outcome resolved with value=0.0
  - sub-agent success → outcome resolved with value=1.0
  - synthesizer conversion tool call → outcome conversion with value=1.0
  - idempotency: multiple calls produce multiple rows (outcomes are append-only)
"""

from __future__ import annotations

import os
from unittest.mock import AsyncMock, patch, MagicMock
from decimal import Decimal

import pytest

os.environ["PROVIDER_USE_MOCKS"] = "true"

import app.tools  # noqa: F401
import app.agents  # noqa: F401

from app.tools.registry import (
    InMemoryGatedTokenStore,
    _set_token_store,
    PostgresGatedTokenStore,
    execute_tool,
    ToolContext,
    GatedConfirmationInvalid,
)


# ---------------------------------------------------------------------------
# Fixtures
# ---------------------------------------------------------------------------


@pytest.fixture(autouse=True)
def use_in_memory_token_store():
    store = InMemoryGatedTokenStore()
    _set_token_store(store)
    yield store
    _set_token_store(PostgresGatedTokenStore())


@pytest.fixture(autouse=True)
def mock_audit():
    async def _noop(*args, **kwargs):
        pass

    with (
        patch("app.tools.registry.audit.log", side_effect=_noop),
        patch("app.audit.logger.log", side_effect=_noop),
        patch("app.graphs.dispatch.audit.log", side_effect=_noop),
        patch("app.agents.synthesizer.audit.log", side_effect=_noop),
    ):
        yield


@pytest.fixture
def recorded_outcomes():
    """Capture calls to record_outcome for assertions."""
    captured = []

    async def _capture(**kwargs):
        captured.append(kwargs)

    with patch("app.outcomes.recorder.AsyncSessionLocal") as mock_session:
        mock_ctx = MagicMock()
        mock_ctx.__aenter__ = AsyncMock(return_value=mock_ctx)
        mock_ctx.__aexit__ = AsyncMock(return_value=False)
        mock_ctx.add = MagicMock()
        mock_ctx.commit = AsyncMock()
        mock_session.return_value = mock_ctx
        yield captured, mock_ctx


# ---------------------------------------------------------------------------
# C.1.1 — Outcome recorder unit tests
# ---------------------------------------------------------------------------


@pytest.mark.asyncio
async def test_record_outcome_creates_row():
    """record_outcome writes an Outcome row to the database."""
    from app.outcomes.recorder import record_outcome

    mock_db = MagicMock()
    mock_db.__aenter__ = AsyncMock(return_value=mock_db)
    mock_db.__aexit__ = AsyncMock(return_value=False)
    mock_db.add = MagicMock()
    mock_db.commit = AsyncMock()

    with patch("app.outcomes.recorder.AsyncSessionLocal", return_value=mock_db):
        await record_outcome(
            customer_id="cust_001",
            session_id="sess-abc",
            turn_id="turn-123",
            agent="sales",
            intent="reserve_vehicle",
            action="reserve_vehicle",
            outcome_type="gated_confirmed",
            outcome_value=1.0,
            meta={"tool": "reserve_vehicle"},
        )

    mock_db.add.assert_called_once()
    added_row = mock_db.add.call_args[0][0]
    assert added_row.agent == "sales"
    assert added_row.outcome_type == "gated_confirmed"
    assert float(added_row.outcome_value) == 1.0
    assert added_row.customer_id == "cust_001"


@pytest.mark.asyncio
async def test_record_outcome_handles_db_error_gracefully():
    """record_outcome must not crash the caller even if DB write fails."""
    from app.outcomes.recorder import record_outcome

    mock_db = MagicMock()
    mock_db.__aenter__ = AsyncMock(return_value=mock_db)
    mock_db.__aexit__ = AsyncMock(return_value=False)
    mock_db.add = MagicMock(side_effect=RuntimeError("DB connection lost"))
    mock_db.commit = AsyncMock()

    with patch("app.outcomes.recorder.AsyncSessionLocal", return_value=mock_db):
        # Should not raise
        await record_outcome(
            customer_id=None,
            session_id=None,
            turn_id=None,
            agent="roadside",
            intent="dispatch_rsa",
            action="dispatch_rsa",
            outcome_type="gated_confirmed",
            outcome_value=1.0,
        )


@pytest.mark.asyncio
async def test_record_outcome_idempotency():
    """Calling record_outcome twice produces two separate rows (append-only)."""
    from app.outcomes.recorder import record_outcome

    rows_added = []

    mock_db = MagicMock()
    mock_db.__aenter__ = AsyncMock(return_value=mock_db)
    mock_db.__aexit__ = AsyncMock(return_value=False)
    mock_db.add = MagicMock(side_effect=lambda row: rows_added.append(row))
    mock_db.commit = AsyncMock()

    with patch("app.outcomes.recorder.AsyncSessionLocal", return_value=mock_db):
        await record_outcome(
            customer_id="cust_001",
            session_id=None,
            turn_id=None,
            agent="finance",
            intent="get_emi",
            action="get_emi_quote",
            outcome_type="resolved",
            outcome_value=1.0,
        )
        await record_outcome(
            customer_id="cust_001",
            session_id=None,
            turn_id=None,
            agent="finance",
            intent="get_emi",
            action="get_emi_quote",
            outcome_type="resolved",
            outcome_value=1.0,
        )

    assert len(rows_added) == 2, "Each call should write a new row (append-only)"


# ---------------------------------------------------------------------------
# C.1.2 — Gated tool outcome capture in registry
# ---------------------------------------------------------------------------


@pytest.mark.asyncio
async def test_gated_confirmed_records_outcome():
    """When a valid token is consumed, gated_confirmed outcome is recorded."""
    recorded = []

    def _mock_nowait(**kwargs):
        recorded.append(kwargs)

    with patch("app.outcomes.recorder.record_outcome_nowait", side_effect=_mock_nowait):
        # First: get the gated pending (no token)
        ctx = ToolContext(
            session_id="sess-1",
            turn_id="turn-1",
            customer_id="cust_001",
        )
        result = await execute_tool("reserve_vehicle", {
            "model_id": "nexon_ev",
            "variant": "Empowered+ LR",
            "color": "Pristine White",
            "city": "Bengaluru",
            "customer_phone": "+91 98765 00001",
            "deposit_inr": 21000,
        }, ctx)

        from app.tools.registry import GatedPending
        assert isinstance(result, GatedPending)
        token = result.token

        # Second: confirm with the token
        ctx_confirm = ToolContext(
            session_id="sess-1",
            turn_id="turn-1",
            customer_id="cust_001",
            gated_confirmation_token=token,
        )
        result2 = await execute_tool("reserve_vehicle", {
            "model_id": "nexon_ev",
            "variant": "Empowered+ LR",
            "color": "Pristine White",
            "city": "Bengaluru",
            "customer_phone": "+91 98765 00001",
            "deposit_inr": 21000,
        }, ctx_confirm)

        assert isinstance(result2, dict)

    # The gated_confirmed outcome should have been recorded
    confirmed = [r for r in recorded if r.get("outcome_type") == "gated_confirmed"]
    assert len(confirmed) >= 1, "gated_confirmed outcome should be recorded on success"
    assert confirmed[0]["outcome_value"] == 1.0


@pytest.mark.asyncio
async def test_gated_cancelled_records_outcome():
    """When an invalid token is provided, gated_cancelled outcome is recorded."""
    recorded = []

    def _mock_nowait(**kwargs):
        recorded.append(kwargs)

    with patch("app.outcomes.recorder.record_outcome_nowait", side_effect=_mock_nowait):
        ctx = ToolContext(
            session_id="sess-2",
            turn_id="turn-2",
            customer_id="cust_002",
            gated_confirmation_token="INVALID_TOKEN_THAT_DOES_NOT_EXIST",
        )
        with pytest.raises(GatedConfirmationInvalid):
            await execute_tool("dispatch_rsa", {
                "vin": "MAT517305RAF22118",
                "location": "NH-44 near Sangareddy",
                "nature": "flat_tire",
                "customer_phone": "+91 98765 00001",
            }, ctx)

    cancelled = [r for r in recorded if r.get("outcome_type") == "gated_cancelled"]
    assert len(cancelled) >= 1, "gated_cancelled outcome should be recorded on invalid token"
    assert cancelled[0]["outcome_value"] == 0.0


# ---------------------------------------------------------------------------
# C.1.3 — Dispatch outcome capture
# ---------------------------------------------------------------------------


@pytest.mark.asyncio
async def test_dispatch_records_resolved_outcome_on_success():
    """Successful sub-agent dispatch records resolved outcome with value=1.0."""
    from app.graphs.dispatch import run_parallel_dispatch
    from app.graphs.state import ConciergeState

    recorded_outcomes = []

    async def _mock_record_outcome(**kwargs):
        recorded_outcomes.append(kwargs)

    with (
        patch("app.graphs.dispatch.record_outcome", side_effect=_mock_record_outcome),
    ):
        from app.graphs.state import SubAgentOutput
        from app.agents.registry import SUB_AGENT_REGISTRY

        # Create a mock agent
        mock_agent = MagicMock()
        mock_agent.invoke = AsyncMock(return_value=SubAgentOutput(
            summary="Test completed",
            structured={"test": True},
            partial=False,
        ))

        original = SUB_AGENT_REGISTRY.get("sales")
        SUB_AGENT_REGISTRY["_test_agent"] = mock_agent
        try:
            state: ConciergeState = {
                "session_id": "sess-dispatch-test",
                "turn_id": "turn-dispatch-test",
                "customer_id": "cust_003",
                "active_sub_agents": ["_test_agent"],
                "extracted_intents": [{"name": "browse_models", "primary": True, "confidence": 0.9}],
                "extracted_entities": {},
                "user_message": "Show me EVs",
            }
            result = await run_parallel_dispatch(state)
        finally:
            del SUB_AGENT_REGISTRY["_test_agent"]

    resolved = [r for r in recorded_outcomes if r.get("outcome_type") == "resolved"]
    assert len(resolved) >= 1
    assert resolved[0]["outcome_value"] == 1.0
    assert resolved[0]["agent"] == "_test_agent"


@pytest.mark.asyncio
async def test_dispatch_records_resolved_outcome_on_timeout():
    """Sub-agent timeout records resolved outcome with value=0.0."""
    import asyncio
    from app.graphs.dispatch import run_parallel_dispatch
    from app.graphs.state import ConciergeState
    from app.agents.registry import SUB_AGENT_REGISTRY

    recorded_outcomes = []

    async def _mock_record_outcome(**kwargs):
        recorded_outcomes.append(kwargs)

    async def _slow_invoke(_state):
        await asyncio.sleep(100)  # Will timeout at 8s

    mock_agent = MagicMock()
    mock_agent.invoke = _slow_invoke

    with (
        patch("app.graphs.dispatch.record_outcome", side_effect=_mock_record_outcome),
        patch("asyncio.wait_for", side_effect=asyncio.TimeoutError),
    ):
        SUB_AGENT_REGISTRY["_slow_agent"] = mock_agent
        try:
            state: ConciergeState = {
                "session_id": "sess-timeout",
                "turn_id": "turn-timeout",
                "customer_id": "cust_004",
                "active_sub_agents": ["_slow_agent"],
                "extracted_intents": [{"name": "get_emi", "primary": True, "confidence": 0.9}],
                "extracted_entities": {},
                "user_message": "EMI?",
            }
            result = await run_parallel_dispatch(state)
        finally:
            del SUB_AGENT_REGISTRY["_slow_agent"]

    timeout_outcomes = [r for r in recorded_outcomes if r.get("outcome_value") == 0.0]
    assert len(timeout_outcomes) >= 1, "Timeout should record outcome_value=0.0"


# ---------------------------------------------------------------------------
# C.1.4 — Synthesizer conversion capture
# ---------------------------------------------------------------------------


@pytest.mark.asyncio
async def test_synthesizer_records_conversion_on_successful_tool_call():
    """Synthesizer records conversion outcome when a conversion tool call succeeded."""
    from app.agents.synthesizer import run_synthesizer
    from app.graphs.state import ConciergeState

    recorded = []

    async def _mock_record_outcome(**kwargs):
        recorded.append(kwargs)

    mock_llm_response = MagicMock()
    mock_llm_response.structured = {"final_message": "Your vehicle is reserved."}
    mock_llm_response.text = None
    mock_llm_response.tool_calls = []
    mock_llm_response.provider_used = "mock"

    state: ConciergeState = {
        "session_id": "sess-synth",
        "turn_id": "turn-synth",
        "customer_id": "cust_005",
        "user_message": "Reserve the Nexon EV",
        "extracted_intents": [{"name": "reserve_vehicle", "primary": True, "confidence": 0.95}],
        "extracted_entities": {"model_id": "nexon_ev"},
        "sub_agent_outputs": {
            "sales": {
                "summary": "Vehicle reserved",
                "structured": {},
                "visual_hint": None,
                "pending_confirmations": [],
                "partial": False,
                "tool_calls_made": [
                    {
                        "name": "reserve_vehicle",
                        "args": {"model_id": "nexon_ev"},
                        "result": {"booking_id": "BK-001", "status": "confirmed"},
                        "error": None,
                        "latency_ms": 300,
                        "reversibility": "gated",
                    }
                ],
            }
        },
        "latency_ms": {},
    }

    with (
        patch("app.providers.call_llm", return_value=mock_llm_response),
        patch("app.agents.synthesizer._pick_visual_payload", AsyncMock(return_value=None)),
        patch("app.agents.synthesizer.record_outcome", side_effect=_mock_record_outcome),
    ):
        await run_synthesizer(state)

    conversions = [r for r in recorded if r.get("outcome_type") == "conversion"]
    assert len(conversions) >= 1, "Conversion outcome should be captured"
    assert conversions[0]["outcome_value"] == 1.0
    assert conversions[0]["action"] == "reserve_vehicle"
