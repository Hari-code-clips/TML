"""Phase G event emission tests.

Tests per G.3:
  - record_outcome fires audit.log("outcome.captured", ...) after writing a row
  - PolicyTuner._upsert_weights fires audit.log("routing.weight_updated", ...)
    for each weight updated
  - fire_and_forget schedules a coroutine (callable)
  - The event payloads include the expected keys
"""

from __future__ import annotations

import os
from unittest.mock import AsyncMock, patch, call, MagicMock

import pytest

os.environ["PROVIDER_USE_MOCKS"] = "true"

# Pre-import the modules so patching works correctly
import app.audit.logger  # noqa: E402


# ---------------------------------------------------------------------------
# Helpers
# ---------------------------------------------------------------------------


def _noop_audit(*args, **kwargs):
    pass


# ---------------------------------------------------------------------------
# Fixtures
# ---------------------------------------------------------------------------


@pytest.fixture(autouse=True)
def disable_notify():
    """Prevent real Postgres NOTIFY calls in all tests here."""
    original = app.audit.logger._NOTIFY_ENABLED
    app.audit.logger._NOTIFY_ENABLED = False
    yield
    app.audit.logger._NOTIFY_ENABLED = original


# ---------------------------------------------------------------------------
# 1. outcome.captured event
# ---------------------------------------------------------------------------


@pytest.mark.asyncio
async def test_record_outcome_fires_outcome_captured_event():
    """record_outcome should fire 'outcome.captured' via fire_and_forget after commit."""

    fired_events: list[str] = []

    def fake_fire_and_forget(event_type: str, **kwargs):
        fired_events.append(event_type)

    with (
        patch("app.outcomes.recorder.AsyncSessionLocal") as mock_session_factory,
        patch(
            "app.outcomes.recorder.audit_logger.fire_and_forget",
            side_effect=fake_fire_and_forget,
        ),
    ):
        # Mock the DB session context manager
        mock_session = AsyncMock()
        mock_session.add = MagicMock()
        mock_session.commit = AsyncMock()
        mock_session_factory.return_value.__aenter__ = AsyncMock(return_value=mock_session)
        mock_session_factory.return_value.__aexit__ = AsyncMock(return_value=False)

        from app.outcomes.recorder import record_outcome

        await record_outcome(
            customer_id="cust-001",
            session_id="sess-001",
            turn_id="turn-001",
            agent="sales",
            intent="reserve_vehicle",
            action="reserve_vehicle",
            outcome_type="conversion",
            outcome_value=1.0,
            meta={"model": "curvv_ev"},
        )

    assert "outcome.captured" in fired_events, (
        f"Expected 'outcome.captured' in fired events, got: {fired_events}"
    )


@pytest.mark.asyncio
async def test_record_outcome_captured_payload_keys():
    """The payload passed to fire_and_forget must include outcome_type and agent."""

    captured_kwargs: dict = {}

    def fake_fire_and_forget(event_type: str, **kwargs):
        if event_type == "outcome.captured":
            captured_kwargs.update(kwargs)

    with (
        patch("app.outcomes.recorder.AsyncSessionLocal") as mock_session_factory,
        patch(
            "app.outcomes.recorder.audit_logger.fire_and_forget",
            side_effect=fake_fire_and_forget,
        ),
    ):
        mock_session = AsyncMock()
        mock_session.add = MagicMock()
        mock_session.commit = AsyncMock()
        mock_session_factory.return_value.__aenter__ = AsyncMock(return_value=mock_session)
        mock_session_factory.return_value.__aexit__ = AsyncMock(return_value=False)

        from app.outcomes.recorder import record_outcome

        await record_outcome(
            customer_id="cust-002",
            session_id="sess-002",
            turn_id="turn-002",
            agent="roadside",
            intent="roadside_assistance",
            action="dispatch_rsa",
            outcome_type="resolved",
            outcome_value=1.0,
        )

    assert "agent" in captured_kwargs, "Expected 'agent' kwarg in fire_and_forget call"
    assert "payload" in captured_kwargs, "Expected 'payload' kwarg in fire_and_forget call"
    payload = captured_kwargs["payload"]
    assert "outcome_type" in payload, "Expected 'outcome_type' in payload"
    assert payload["outcome_type"] == "resolved"
    assert "outcome_value" in payload


# ---------------------------------------------------------------------------
# 2. routing.weight_updated event
# ---------------------------------------------------------------------------


@pytest.mark.asyncio
async def test_policy_tuner_upsert_fires_weight_updated_event():
    """PolicyTuner._upsert_weights should fire 'routing.weight_updated' per weight."""

    fired_events: list[str] = []

    def fake_fire_and_forget(event_type: str, **kwargs):
        fired_events.append(event_type)

    with (
        patch("app.supervisor.policy_tuner.AsyncSessionLocal") as mock_session_factory,
        patch(
            "app.supervisor.policy_tuner.audit_logger.fire_and_forget",
            side_effect=fake_fire_and_forget,
        ),
    ):
        mock_session = AsyncMock()
        mock_session.add = MagicMock()
        mock_session.commit = AsyncMock()

        # Simulate existing row found (scalar returns an id)
        async def scalar_side_effect(stmt):
            # First call: check existence → return an ID (row exists)
            # Second call: get old_weight → return 1.0
            if not hasattr(scalar_side_effect, "_call_count"):
                scalar_side_effect._call_count = 0
            scalar_side_effect._call_count += 1
            if scalar_side_effect._call_count % 2 == 1:
                return 42  # existing id
            return 1.0  # old weight

        mock_session.scalar = AsyncMock(side_effect=scalar_side_effect)
        mock_session.execute = AsyncMock()
        mock_session_factory.return_value.__aenter__ = AsyncMock(return_value=mock_session)
        mock_session_factory.return_value.__aexit__ = AsyncMock(return_value=False)

        from app.supervisor.policy_tuner import PolicyTuner

        tuner = PolicyTuner()
        weights = {
            ("reserve_vehicle", "sales"): 1.3,
            ("roadside_assistance", "roadside"): 1.1,
        }
        count = await tuner._upsert_weights(weights)

    assert count == 2
    weight_events = [e for e in fired_events if e == "routing.weight_updated"]
    assert len(weight_events) == 2, (
        f"Expected 2 'routing.weight_updated' events, got {len(weight_events)}"
    )


@pytest.mark.asyncio
async def test_policy_tuner_weight_updated_payload_keys():
    """routing.weight_updated payload must include intent, agent, new_weight."""

    captured_payloads: list[dict] = []

    def fake_fire_and_forget(event_type: str, **kwargs):
        if event_type == "routing.weight_updated":
            captured_payloads.append(kwargs.get("payload", {}))

    with (
        patch("app.supervisor.policy_tuner.AsyncSessionLocal") as mock_session_factory,
        patch(
            "app.supervisor.policy_tuner.audit_logger.fire_and_forget",
            side_effect=fake_fire_and_forget,
        ),
    ):
        mock_session = AsyncMock()
        mock_session.add = MagicMock()
        mock_session.commit = AsyncMock()

        # New row (no existing)
        mock_session.scalar = AsyncMock(return_value=None)
        mock_session.execute = AsyncMock()
        mock_session_factory.return_value.__aenter__ = AsyncMock(return_value=mock_session)
        mock_session_factory.return_value.__aexit__ = AsyncMock(return_value=False)

        from app.supervisor.policy_tuner import PolicyTuner

        tuner = PolicyTuner()
        await tuner._upsert_weights({("ev_trip_plan", "ev_advisor"): 1.4})

    assert len(captured_payloads) == 1
    p = captured_payloads[0]
    assert p.get("intent") == "ev_trip_plan"
    assert p.get("agent") == "ev_advisor"
    assert p.get("new_weight") == 1.4
