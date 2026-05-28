"""M4 SSE streaming tests — PROVIDER_USE_MOCKS=true (default). No Postgres needed.

Phase B addition: test_streaming_emits_finance_subagent_for_get_emi_intent
"""

from __future__ import annotations

import json
import os
from unittest.mock import AsyncMock, MagicMock, patch

import pytest

# Force mocks mode before any app imports
os.environ.setdefault("PROVIDER_USE_MOCKS", "true")

# Force registrations before tests
import app.tools  # noqa: F401
import app.agents  # noqa: F401  — triggers all agent registrations including Phase B

from app.tools.registry import InMemoryGatedTokenStore, _set_token_store, PostgresGatedTokenStore


# ---------------------------------------------------------------------------
# Fixtures
# ---------------------------------------------------------------------------


@pytest.fixture(autouse=True)
def use_in_memory_token_store():
    """Replace Postgres token store with in-memory for all M4 tests."""
    store = InMemoryGatedTokenStore()
    _set_token_store(store)
    yield store
    _set_token_store(PostgresGatedTokenStore())


@pytest.fixture(autouse=True)
def mock_audit_log():
    """Replace audit.log everywhere with an AsyncMock."""
    with (
        patch("app.tools.registry.audit.log", new_callable=AsyncMock),
        patch("app.audit.logger.log", new_callable=AsyncMock),
        patch("app.agents.intent_router.audit.log", new_callable=AsyncMock),
        patch("app.agents.synthesizer.audit.log", new_callable=AsyncMock),
        patch("app.graphs.dispatch.audit.log", new_callable=AsyncMock),
        patch("app.agents.base.audit.log", new_callable=AsyncMock),
        patch("app.api.sessions.audit.log", new_callable=AsyncMock),
        patch("app.api.turns.audit.log", new_callable=AsyncMock),
        patch("app.providers.audit.log", new_callable=AsyncMock),
    ):
        yield


def _parse_sse_stream(content: bytes) -> list[dict]:
    """Parse raw SSE bytes into a list of {event, data} dicts."""
    events = []
    current_event: dict = {}
    for line in content.decode("utf-8").splitlines():
        line = line.strip()
        if line.startswith("event:"):
            current_event["event"] = line[len("event:"):].strip()
        elif line.startswith("data:"):
            raw = line[len("data:"):].strip()
            try:
                current_event["data"] = json.loads(raw)
            except json.JSONDecodeError:
                current_event["data"] = raw
        elif line == "" and current_event:
            events.append(current_event)
            current_event = {}
    if current_event:
        events.append(current_event)
    return events


def _make_session_mocks(fake_session_id: str):
    """Return a configured mock DB context for the session lookup in turns endpoint."""
    import uuid

    mock_session_obj = MagicMock()
    mock_session_obj.id = fake_session_id
    mock_session_obj.customer_id = None
    mock_session_obj.started_at = None
    mock_session_obj.locale = "en-IN"

    mock_turns_db = AsyncMock()
    mock_turns_db.__aenter__ = AsyncMock(return_value=mock_turns_db)
    mock_turns_db.__aexit__ = AsyncMock(return_value=False)
    mock_turns_db.commit = AsyncMock()
    mock_turns_db.add = MagicMock()

    mock_turns_result = AsyncMock()
    mock_turns_result.scalar_one_or_none = MagicMock(return_value=mock_session_obj)
    mock_turns_db.execute = AsyncMock(return_value=mock_turns_result)

    return mock_turns_db


# ---------------------------------------------------------------------------
# Test 1: Event sequence assertion
# ---------------------------------------------------------------------------


async def test_streaming_emits_event_sequence():
    """Assert events arrive in the required order: turn.start → intent.extracted
    → subagent.started → subagent.complete → ≥1 token.delta → visual.payload → turn.complete.
    """
    import uuid
    from httpx import ASGITransport, AsyncClient
    from app.main import app

    fake_session_id = str(uuid.uuid4())
    mock_turns_db = _make_session_mocks(fake_session_id)

    with (
        patch("app.api.turns.AsyncSessionLocal") as mock_turns_local,
        patch("app.api.turns.get_or_build_graph") as mock_graph_getter,
    ):
        mock_turns_local.return_value = mock_turns_db

        from app.graphs.concierge import build_concierge_graph
        real_graph = build_concierge_graph(checkpointer=None)
        mock_graph_getter.return_value = real_graph

        async with AsyncClient(
            transport=ASGITransport(app=app), base_url="http://test"
        ) as client:
            # Use streaming to collect the SSE response
            async with client.stream(
                "POST",
                f"/api/sessions/{fake_session_id}/turns",
                json={"text": "Show me the Nexon EV"},
                headers={"Accept": "text/event-stream"},
            ) as response:
                assert response.status_code == 200
                raw_bytes = await response.aread()

    events = _parse_sse_stream(raw_bytes)
    event_types = [e.get("event") for e in events]

    # Assert each required event type is present
    assert "turn.start" in event_types, f"Missing turn.start. Got: {event_types}"
    assert "intent.extracted" in event_types, f"Missing intent.extracted. Got: {event_types}"
    assert "subagent.started" in event_types, f"Missing subagent.started. Got: {event_types}"
    assert "subagent.complete" in event_types, f"Missing subagent.complete. Got: {event_types}"
    assert "token.delta" in event_types, f"Missing token.delta. Got: {event_types}"
    assert "visual.payload" in event_types, f"Missing visual.payload. Got: {event_types}"
    assert "turn.complete" in event_types, f"Missing turn.complete. Got: {event_types}"

    # Assert ORDER: turn.start is first, turn.complete is last
    assert event_types[0] == "turn.start", f"Expected turn.start first, got: {event_types[0]}"
    assert event_types[-1] == "turn.complete", (
        f"Expected turn.complete last, got: {event_types[-1]}"
    )

    # Assert ordering: intent.extracted before subagent.started
    idx_intent = event_types.index("intent.extracted")
    idx_subagent_started = event_types.index("subagent.started")
    assert idx_intent < idx_subagent_started, (
        "intent.extracted must come before subagent.started"
    )

    # Assert ordering: subagent.complete before token.delta
    idx_subagent_complete = event_types.index("subagent.complete")
    idx_token_delta = event_types.index("token.delta")
    assert idx_subagent_complete < idx_token_delta, (
        "subagent.complete must come before token.delta"
    )

    # Assert ordering: token.delta before visual.payload
    idx_visual = event_types.index("visual.payload")
    assert idx_token_delta < idx_visual, "token.delta must come before visual.payload"

    # Assert ordering: visual.payload before turn.complete
    idx_complete = event_types.index("turn.complete")
    assert idx_visual < idx_complete, "visual.payload must come before turn.complete"

    # Assert at least one token.delta
    token_deltas = [e for e in events if e.get("event") == "token.delta"]
    assert len(token_deltas) >= 1, "Expected at least one token.delta event"


# ---------------------------------------------------------------------------
# Test 2: turn.complete contains the model_card visual payload
# ---------------------------------------------------------------------------


async def test_sse_stream_for_nexon_ev_contains_model_card():
    """Refactored M3 test: consumes SSE stream and finds turn.complete with model_card."""
    import uuid
    from httpx import ASGITransport, AsyncClient
    from app.main import app

    fake_session_id = str(uuid.uuid4())
    mock_turns_db = _make_session_mocks(fake_session_id)

    with (
        patch("app.api.turns.AsyncSessionLocal") as mock_turns_local,
        patch("app.api.turns.get_or_build_graph") as mock_graph_getter,
    ):
        mock_turns_local.return_value = mock_turns_db

        from app.graphs.concierge import build_concierge_graph
        real_graph = build_concierge_graph(checkpointer=None)
        mock_graph_getter.return_value = real_graph

        async with AsyncClient(
            transport=ASGITransport(app=app), base_url="http://test"
        ) as client:
            async with client.stream(
                "POST",
                f"/api/sessions/{fake_session_id}/turns",
                json={"text": "Show me the Nexon EV"},
                headers={"Accept": "text/event-stream"},
            ) as response:
                assert response.status_code == 200
                raw_bytes = await response.aread()

    events = _parse_sse_stream(raw_bytes)

    # Find turn.complete
    complete_events = [e for e in events if e.get("event") == "turn.complete"]
    assert len(complete_events) == 1, (
        f"Expected exactly 1 turn.complete event, got {len(complete_events)}"
    )

    data = complete_events[0]["data"]
    assert data.get("final_message"), "Expected non-empty final_message in turn.complete"

    vp = data.get("visual_payload")
    assert vp is not None, f"Expected visual_payload in turn.complete, got None. Data: {data}"
    assert vp.get("type") == "model_card", f"Expected model_card, got {vp.get('type')}"

    model_data = vp.get("data", {})
    model_id = model_data.get("model_id", "")
    assert "nexon" in model_id.lower(), (
        f"Expected model_id to contain 'nexon', got: {model_id}"
    )


# ---------------------------------------------------------------------------
# Test 3: gated.surfaced appears in SSE stream for reserve_vehicle intent
# ---------------------------------------------------------------------------


async def test_full_streaming_surfaces_gated_pending_for_reserve_vehicle():
    """POST 'Reserve a Curvv EV in Bangalore' — assert gated.surfaced event appears
    in the SSE stream and turn.complete.pending_confirmations is non-empty with a
    valid token.
    """
    import uuid
    from httpx import ASGITransport, AsyncClient
    from app.main import app

    fake_session_id = str(uuid.uuid4())
    mock_turns_db = _make_session_mocks(fake_session_id)

    with (
        patch("app.api.turns.AsyncSessionLocal") as mock_turns_local,
        patch("app.api.turns.get_or_build_graph") as mock_graph_getter,
    ):
        mock_turns_local.return_value = mock_turns_db

        from app.graphs.concierge import build_concierge_graph
        real_graph = build_concierge_graph(checkpointer=None)
        mock_graph_getter.return_value = real_graph

        async with AsyncClient(
            transport=ASGITransport(app=app), base_url="http://test"
        ) as client:
            async with client.stream(
                "POST",
                f"/api/sessions/{fake_session_id}/turns",
                json={"text": "Reserve a Curvv EV in Bangalore"},
                headers={"Accept": "text/event-stream"},
            ) as response:
                assert response.status_code == 200
                raw_bytes = await response.aread()

    events = _parse_sse_stream(raw_bytes)
    event_types = [e.get("event") for e in events]

    # gated.surfaced must appear
    assert "gated.surfaced" in event_types, (
        f"Expected gated.surfaced event in SSE stream. Got: {event_types}"
    )

    # Validate gated.surfaced event payload
    gated_events = [e for e in events if e.get("event") == "gated.surfaced"]
    assert len(gated_events) >= 1, "Expected at least one gated.surfaced event"

    gated_data = gated_events[0]["data"]
    assert gated_data.get("token"), "Expected non-empty token in gated.surfaced"
    assert gated_data.get("tool") == "reserve_vehicle", (
        f"Expected tool=reserve_vehicle, got: {gated_data.get('tool')}"
    )
    assert gated_data.get("summary"), "Expected non-empty summary in gated.surfaced"

    # turn.complete.pending_confirmations must be non-empty
    complete_events = [e for e in events if e.get("event") == "turn.complete"]
    assert len(complete_events) == 1, "Expected exactly one turn.complete event"

    complete_data = complete_events[0]["data"]
    pending = complete_data.get("pending_confirmations", [])
    assert len(pending) > 0, (
        f"Expected non-empty pending_confirmations in turn.complete. Got: {pending}"
    )
    first_pending = pending[0]
    assert first_pending.get("token"), "Expected valid token in pending_confirmations"
    assert first_pending.get("tool") == "reserve_vehicle", (
        f"Expected tool=reserve_vehicle in pending_confirmations"
    )

    # Sanity: gated.surfaced token matches turn.complete pending token
    assert gated_data["token"] == first_pending["token"], (
        "Token in gated.surfaced must match token in turn.complete.pending_confirmations"
    )


# ---------------------------------------------------------------------------
# Test 4: No false positives — "Show me the Nexon EV" has no pending_confirmations
# ---------------------------------------------------------------------------


async def test_browse_query_has_no_pending_confirmations():
    """'Show me the Nexon EV' is a read-only browse — pending_confirmations must be empty."""
    import uuid
    from httpx import ASGITransport, AsyncClient
    from app.main import app

    fake_session_id = str(uuid.uuid4())
    mock_turns_db = _make_session_mocks(fake_session_id)

    with (
        patch("app.api.turns.AsyncSessionLocal") as mock_turns_local,
        patch("app.api.turns.get_or_build_graph") as mock_graph_getter,
    ):
        mock_turns_local.return_value = mock_turns_db

        from app.graphs.concierge import build_concierge_graph
        real_graph = build_concierge_graph(checkpointer=None)
        mock_graph_getter.return_value = real_graph

        async with AsyncClient(
            transport=ASGITransport(app=app), base_url="http://test"
        ) as client:
            async with client.stream(
                "POST",
                f"/api/sessions/{fake_session_id}/turns",
                json={"text": "Show me the Nexon EV"},
                headers={"Accept": "text/event-stream"},
            ) as response:
                assert response.status_code == 200
                raw_bytes = await response.aread()

    events = _parse_sse_stream(raw_bytes)
    event_types = [e.get("event") for e in events]

    # gated.surfaced must NOT appear for a simple browse request
    assert "gated.surfaced" not in event_types, (
        f"Did not expect gated.surfaced for browse query. Got: {event_types}"
    )

    # turn.complete.pending_confirmations must be empty
    complete_events = [e for e in events if e.get("event") == "turn.complete"]
    assert len(complete_events) == 1, "Expected exactly one turn.complete"
    pending = complete_events[0]["data"].get("pending_confirmations", [])
    assert len(pending) == 0, (
        f"Expected empty pending_confirmations for browse query, got: {pending}"
    )


# ---------------------------------------------------------------------------
# Test 5 (Phase B): Finance sub-agent starts for get_emi intent
# ---------------------------------------------------------------------------


async def test_streaming_emits_finance_subagent_for_get_emi_intent():
    """'What's my EMI for Nexon EV?' triggers finance sub-agent in SSE stream."""
    import uuid
    from httpx import ASGITransport, AsyncClient
    from app.main import app

    fake_session_id = str(uuid.uuid4())
    mock_turns_db = _make_session_mocks(fake_session_id)

    with (
        patch("app.api.turns.AsyncSessionLocal") as mock_turns_local,
        patch("app.api.turns.get_or_build_graph") as mock_graph_getter,
    ):
        mock_turns_local.return_value = mock_turns_db

        from app.graphs.concierge import build_concierge_graph
        real_graph = build_concierge_graph(checkpointer=None)
        mock_graph_getter.return_value = real_graph

        async with AsyncClient(
            transport=ASGITransport(app=app), base_url="http://test"
        ) as client:
            async with client.stream(
                "POST",
                f"/api/sessions/{fake_session_id}/turns",
                json={"text": "What's my EMI for Nexon EV on-road 22 lakhs, 20% down, 7 years?"},
                headers={"Accept": "text/event-stream"},
            ) as response:
                assert response.status_code == 200
                raw_bytes = await response.aread()

    events = _parse_sse_stream(raw_bytes)

    # Filter subagent.started events — the SSE event payload uses "name" (not "agent")
    started_events = [e for e in events if e.get("event") == "subagent.started"]
    started_agents = [e.get("data", {}).get("name") for e in started_events]

    # Finance sub-agent must be started
    assert "finance" in started_agents, (
        f"Expected finance sub-agent to start for EMI intent. "
        f"Got started agents: {started_agents}"
    )

    # subagent.complete must appear for finance — also uses "name" key
    complete_events = [e for e in events if e.get("event") == "subagent.complete"]
    complete_agents = [e.get("data", {}).get("name") for e in complete_events]
    assert "finance" in complete_agents, (
        f"Expected finance sub-agent to complete. Got completed: {complete_agents}"
    )


# ---------------------------------------------------------------------------
# Test: turn.complete carries suggested_next_actions (cross-sell chips)
# ---------------------------------------------------------------------------


async def test_turn_complete_carries_suggested_next_actions():
    """Browse a model -> turn.complete should include 2-3 next-action chips."""
    import uuid
    from httpx import ASGITransport, AsyncClient
    from app.main import app

    fake_session_id = str(uuid.uuid4())
    mock_turns_db = _make_session_mocks(fake_session_id)

    with (
        patch("app.api.turns.AsyncSessionLocal") as mock_turns_local,
        patch("app.api.turns.get_or_build_graph") as mock_graph_getter,
    ):
        mock_turns_local.return_value = mock_turns_db

        from app.graphs.concierge import build_concierge_graph
        real_graph = build_concierge_graph(checkpointer=None)
        mock_graph_getter.return_value = real_graph

        async with AsyncClient(
            transport=ASGITransport(app=app), base_url="http://test"
        ) as client:
            async with client.stream(
                "POST",
                f"/api/sessions/{fake_session_id}/turns",
                json={"text": "Show me the Curvv EV"},
                headers={"Accept": "text/event-stream"},
            ) as response:
                assert response.status_code == 200
                raw_bytes = await response.aread()

    events = _parse_sse_stream(raw_bytes)
    complete = [e for e in events if e.get("event") == "turn.complete"]
    assert len(complete) == 1

    actions = complete[0]["data"].get("suggested_next_actions") or []
    assert len(actions) >= 1, (
        f"Expected at least one suggested_next_action chip; got {actions}"
    )
    # Each chip must have label + hint_text
    for action in actions:
        assert action.get("label"), f"Chip missing label: {action}"
        assert action.get("hint_text"), f"Chip missing hint_text: {action}"
