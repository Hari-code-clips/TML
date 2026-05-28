"""M3 graph tests — PROVIDER_USE_MOCKS=true (default). No Postgres needed."""

from __future__ import annotations

import os
from unittest.mock import AsyncMock, MagicMock, patch

import pytest

# Force mocks mode before any app imports
os.environ.setdefault("PROVIDER_USE_MOCKS", "true")

# ---------------------------------------------------------------------------
# Force registrations before tests
# ---------------------------------------------------------------------------
import app.tools  # noqa: F401
import app.agents.sales  # noqa: F401

from app.tools.registry import InMemoryGatedTokenStore, _set_token_store, PostgresGatedTokenStore
from app.graphs.state import ConciergeState


# ---------------------------------------------------------------------------
# Fixtures
# ---------------------------------------------------------------------------


@pytest.fixture(autouse=True)
def use_in_memory_token_store():
    """Replace Postgres token store with in-memory for all M3 tests."""
    store = InMemoryGatedTokenStore()
    _set_token_store(store)
    yield store
    _set_token_store(PostgresGatedTokenStore())


@pytest.fixture(autouse=True)
def mock_audit_log():
    """Replace audit.log everywhere with an AsyncMock."""
    with (
        patch("app.tools.registry.audit.log", new_callable=AsyncMock) as m1,
        patch("app.audit.logger.log", new_callable=AsyncMock) as m2,
        patch("app.agents.intent_router.audit.log", new_callable=AsyncMock) as m3,
        patch("app.agents.synthesizer.audit.log", new_callable=AsyncMock) as m4,
        patch("app.graphs.dispatch.audit.log", new_callable=AsyncMock) as m5,
        patch("app.agents.base.audit.log", new_callable=AsyncMock) as m6,
        patch("app.api.sessions.audit.log", new_callable=AsyncMock) as m7,
        patch("app.api.turns.audit.log", new_callable=AsyncMock) as m8,
        patch("app.providers.audit.log", new_callable=AsyncMock) as m9,
    ):
        yield {
            "registry": m1,
            "logger": m2,
            "intent_router": m3,
            "synthesizer": m4,
            "dispatch": m5,
            "base": m6,
            "sessions_api": m7,
            "turns_api": m8,
            "providers": m9,
        }


def _make_state(**kwargs) -> ConciergeState:
    base: ConciergeState = {
        "session_id": "test-session-m3",
        "customer_id": None,
        "turn_id": "test-turn-m3",
        "user_message": "",
        "locale": "en-IN",
        "latency_ms": {},
    }
    base.update(kwargs)
    return base


# ---------------------------------------------------------------------------
# 1. Intent router — browse_models for "Show me the Nexon EV"
# ---------------------------------------------------------------------------


async def test_intent_router_extracts_browse_models_for_show_me_nexon():
    from app.agents.intent_router import run_intent_router

    state = _make_state(user_message="Show me the Nexon EV")
    result = await run_intent_router(state)

    intent_names = [i.get("name") for i in result.get("extracted_intents", [])]
    assert "browse_models" in intent_names, f"Expected browse_models in {intent_names}"

    entities = result.get("extracted_entities", {})
    model_id = entities.get("model_id", "")
    assert "nexon" in model_id.lower(), f"Expected nexon in model_id, got: {model_id}"


# ---------------------------------------------------------------------------
# 2. Intent router — multi-intent for Curvv sample message
# ---------------------------------------------------------------------------


async def test_intent_router_multi_intent_for_curvv_18_lakh_bangalore_mysore():
    from app.agents.intent_router import run_intent_router

    msg = (
        "I'm considering a Curvv EV for around 18 lakhs. "
        "I commute about 40 km a day in Bangalore but also travel to Mysore monthly. "
        "What are my options?"
    )
    state = _make_state(user_message=msg)
    result = await run_intent_router(state)

    intents = result.get("extracted_intents", [])
    assert len(intents) >= 2, f"Expected at least 2 intents, got {len(intents)}: {intents}"

    active = result.get("active_sub_agents", [])
    assert "sales" in active, f"Expected 'sales' in active_sub_agents: {active}"


# ---------------------------------------------------------------------------
# 3. Sales agent — structured for browse_models intent
# ---------------------------------------------------------------------------


async def test_sales_agent_returns_structured_for_show_me_nexon_ev():
    from app.agents.sales.agent import SalesSubAgent

    state = _make_state(
        user_message="Show me the Nexon EV",
        extracted_intents=[{"name": "browse_models", "confidence": 0.92, "primary": True}],
        extracted_entities={"model_id": "nexon_ev"},
        active_sub_agents=["sales"],
    )

    agent = SalesSubAgent()
    output = await agent.invoke(state)

    assert not output.partial, "Expected non-partial output"
    structured = output.structured
    recs = structured.get("recommended_models", [])
    assert len(recs) > 0, "Expected at least one recommended_models entry"

    assert output.visual_hint in ("model_card", "model_comparison", "generated_image"), (
        f"Unexpected visual_hint: {output.visual_hint}"
    )
    assert output.visual_hint == "model_card", f"Expected model_card, got {output.visual_hint}"


# ---------------------------------------------------------------------------
# 4. Sales agent — price breakdown for get_price intent
# ---------------------------------------------------------------------------


async def test_sales_agent_returns_price_breakdown_for_get_price_intent():
    from app.agents.sales.agent import SalesSubAgent

    state = _make_state(
        user_message="What is the on-road price of Curvv EV in Bengaluru?",
        extracted_intents=[{"name": "get_price", "confidence": 0.93, "primary": True}],
        extracted_entities={"model_id": "curvv_ev", "variant": "Empowered X 55", "city": "Bengaluru"},
        active_sub_agents=["sales"],
    )

    agent = SalesSubAgent()
    output = await agent.invoke(state)

    structured = output.structured
    price = structured.get("on_road_price")
    assert price is not None, "Expected on_road_price in structured output"
    assert price.get("on_road_inr", 0) > 0, (
        f"Expected positive on_road_inr, got: {price.get('on_road_inr')}"
    )


# ---------------------------------------------------------------------------
# 5. Synthesizer — composes reply with visual payload
# ---------------------------------------------------------------------------


async def test_synthesizer_composes_reply_with_visual_payload():
    from app.agents.synthesizer import run_synthesizer
    from app.graphs.state import SubAgentOutput

    sales_output = SubAgentOutput(
        summary="Nexon EV starts at ₹13.99L. Great for city commutes.",
        structured={
            "recommended_models": [
                {
                    "model_id": "nexon_ev",
                    "display_name": "Nexon EV",
                    "segment": "compact_suv",
                    "starting_price_inr": 1399000,
                    "powertrain": "EV",
                    "fit_reason": "Best-seller compact EV",
                }
            ],
            "selected_variant": {"model_id": "nexon_ev", "variant": "Creative+ MR"},
            "on_road_price": None,
            "next_action": "browse",
        },
        visual_hint="model_card",
    )

    state = _make_state(
        user_message="Show me the Nexon EV",
        extracted_intents=[{"name": "browse_models", "confidence": 0.92, "primary": True}],
        extracted_entities={"model_id": "nexon_ev"},
        active_sub_agents=["sales"],
        sub_agent_outputs={"sales": sales_output.model_dump()},
    )

    result = await run_synthesizer(state)

    assert result.get("final_message"), "Expected non-empty final_message"
    vp = result.get("visual_payload")
    assert vp is not None, "Expected visual_payload"
    assert vp.get("type") == "model_card", f"Expected model_card, got: {vp.get('type')}"


# ---------------------------------------------------------------------------
# 6. Full graph — POST /sessions then POST /sessions/{id}/turns
# ---------------------------------------------------------------------------


async def test_full_graph_for_show_me_nexon_ev_returns_model_card_payload():
    """Full end-to-end through the API + graph without Postgres.

    M4 update: the endpoint now returns SSE. We consume the stream and
    find the turn.complete event to assert model_card visual_payload.
    """
    from unittest.mock import AsyncMock, patch, MagicMock
    import json
    import uuid

    from httpx import ASGITransport, AsyncClient
    from app.main import app

    fake_session_id = str(uuid.uuid4())
    fake_customer_id = None

    # Mock session DB operations
    mock_session_obj = MagicMock()
    mock_session_obj.id = fake_session_id
    mock_session_obj.customer_id = fake_customer_id
    mock_session_obj.started_at = None
    mock_session_obj.locale = "en-IN"

    def _parse_sse(content: bytes) -> list[dict]:
        events = []
        current: dict = {}
        for line in content.decode("utf-8").splitlines():
            line = line.strip()
            if line.startswith("event:"):
                current["event"] = line[len("event:"):].strip()
            elif line.startswith("data:"):
                raw = line[len("data:"):].strip()
                try:
                    current["data"] = json.loads(raw)
                except json.JSONDecodeError:
                    current["data"] = raw
            elif line == "" and current:
                events.append(current)
                current = {}
        if current:
            events.append(current)
        return events

    with (
        patch("app.api.sessions.AsyncSessionLocal") as mock_session_local,
        patch("app.api.turns.AsyncSessionLocal") as mock_turns_local,
        patch("app.api.turns.get_or_build_graph") as mock_graph_getter,
    ):
        # Setup session creation mock
        mock_db = AsyncMock()
        mock_db.__aenter__ = AsyncMock(return_value=mock_db)
        mock_db.__aexit__ = AsyncMock(return_value=False)
        mock_db.flush = AsyncMock()
        mock_db.refresh = AsyncMock()
        mock_db.commit = AsyncMock()
        mock_db.add = MagicMock()

        async def fake_refresh(obj):
            obj.id = fake_session_id
            obj.started_at = None

        mock_db.refresh.side_effect = fake_refresh
        mock_session_local.return_value = mock_db

        # Setup turns DB mock
        mock_turns_db = AsyncMock()
        mock_turns_db.__aenter__ = AsyncMock(return_value=mock_turns_db)
        mock_turns_db.__aexit__ = AsyncMock(return_value=False)
        mock_turns_db.commit = AsyncMock()
        mock_turns_db.add = MagicMock()

        # For the session fetch in turns endpoint
        mock_turns_result = AsyncMock()
        mock_turns_result.scalar_one_or_none = MagicMock(return_value=mock_session_obj)
        mock_turns_db.execute = AsyncMock(return_value=mock_turns_result)
        mock_turns_local.return_value = mock_turns_db

        # Setup graph mock to run the real graph
        from app.graphs.concierge import build_concierge_graph
        real_graph = build_concierge_graph(checkpointer=None)
        mock_graph_getter.return_value = real_graph

        async with AsyncClient(
            transport=ASGITransport(app=app), base_url="http://test"
        ) as client:
            # Consume the SSE stream
            async with client.stream(
                "POST",
                f"/api/sessions/{fake_session_id}/turns",
                json={"text": "Show me the Nexon EV"},
                headers={"Accept": "text/event-stream"},
            ) as response:
                assert response.status_code == 200, f"Turn failed: {response.status_code}"
                raw_bytes = await response.aread()

    events = _parse_sse(raw_bytes)
    event_types = [e.get("event") for e in events]

    # Find turn.complete event
    complete_events = [e for e in events if e.get("event") == "turn.complete"]
    assert len(complete_events) >= 1, (
        f"Expected turn.complete event in SSE stream. Got event types: {event_types}"
    )

    data = complete_events[0]["data"]
    assert data.get("final_message"), "Expected non-empty final_message"

    vp = data.get("visual_payload")
    assert vp is not None, f"Expected visual_payload, got None. Data: {data}"
    assert vp.get("type") == "model_card", f"Expected model_card, got {vp.get('type')}"

    # Check model_id contains nexon
    model_data = vp.get("data", {})
    model_id = model_data.get("model_id", "")
    assert "nexon" in model_id.lower(), (
        f"Expected model_id to contain 'nexon', got: {model_id}"
    )


# ---------------------------------------------------------------------------
# 7. Audit chain test
# ---------------------------------------------------------------------------


async def test_full_graph_writes_full_audit_chain(mock_audit_log):
    """Verify that the graph writes the expected audit events."""
    import uuid
    from unittest.mock import patch, MagicMock, AsyncMock
    from httpx import ASGITransport, AsyncClient
    from app.main import app

    fake_session_id = str(uuid.uuid4())

    mock_session_obj = MagicMock()
    mock_session_obj.id = fake_session_id
    mock_session_obj.customer_id = None
    mock_session_obj.started_at = None
    mock_session_obj.locale = "en-IN"

    # Collect all audit.log calls made during the run
    all_audit_calls: list[str] = []

    # We need to capture calls from the real audit functions
    async def capture_audit(event_type, **kwargs):
        all_audit_calls.append(event_type)

    with (
        patch("app.api.sessions.audit.log", side_effect=capture_audit),
        patch("app.api.turns.audit.log", side_effect=capture_audit),
        patch("app.agents.intent_router.audit.log", side_effect=capture_audit),
        patch("app.agents.synthesizer.audit.log", side_effect=capture_audit),
        patch("app.graphs.dispatch.audit.log", side_effect=capture_audit),
        patch("app.agents.base.audit.log", side_effect=capture_audit),
        patch("app.tools.registry.audit.log", side_effect=capture_audit),
        patch("app.providers.audit.log", side_effect=capture_audit),
        patch("app.api.turns.AsyncSessionLocal") as mock_turns_local,
        patch("app.api.turns.get_or_build_graph") as mock_graph_getter,
    ):
        mock_turns_db = AsyncMock()
        mock_turns_db.__aenter__ = AsyncMock(return_value=mock_turns_db)
        mock_turns_db.__aexit__ = AsyncMock(return_value=False)
        mock_turns_db.commit = AsyncMock()
        mock_turns_db.add = MagicMock()

        mock_turns_result = AsyncMock()
        mock_turns_result.scalar_one_or_none = MagicMock(return_value=mock_session_obj)
        mock_turns_db.execute = AsyncMock(return_value=mock_turns_result)
        mock_turns_local.return_value = mock_turns_db

        from app.graphs.concierge import build_concierge_graph
        real_graph = build_concierge_graph(checkpointer=None)
        mock_graph_getter.return_value = real_graph

        async with AsyncClient(
            transport=ASGITransport(app=app), base_url="http://test"
        ) as client:
            # M4: endpoint now returns SSE — consume the full stream
            async with client.stream(
                "POST",
                f"/api/sessions/{fake_session_id}/turns",
                json={"text": "Show me the Nexon EV"},
                headers={"Accept": "text/event-stream"},
            ) as resp:
                assert resp.status_code == 200
                await resp.aread()

    # Verify expected audit events were fired
    assert "turn.start" in all_audit_calls, f"Missing turn.start. Got: {all_audit_calls}"
    assert "intent.extracted" in all_audit_calls, f"Missing intent.extracted. Got: {all_audit_calls}"
    # subagent.invoke is called by dispatch node (may be called by base too)
    assert "subagent.invoke" in all_audit_calls or "subagent.complete" in all_audit_calls, (
        f"Missing subagent events. Got: {all_audit_calls}"
    )
    assert "turn.complete" in all_audit_calls, f"Missing turn.complete. Got: {all_audit_calls}"
    # tool.invoke should be present (sales tools are called)
    assert "tool.invoke" in all_audit_calls, f"Missing tool.invoke. Got: {all_audit_calls}"


# ---------------------------------------------------------------------------
# 8. Provider fallback test
# ---------------------------------------------------------------------------


async def test_provider_fallback_triggers_when_killswitch_true():
    """When killswitch is True, call_llm falls back to OpenAI, emitting provider.fallback."""
    from unittest.mock import patch, AsyncMock
    from app.graphs.state import IntentExtraction

    fallback_events: list[str] = []

    async def capture_fallback(event_type, **kwargs):
        fallback_events.append(event_type)

    mock_openai_response = {
        "text": "",
        "structured": {"intents": [], "entities": {}, "requires_authentication": False},
        "tool_calls": [],
        "provider_used": "gpt-4o",
        "latency_ms": 100,
    }

    with (
        patch("app.config.settings.provider_use_mocks", False),
        patch("app.config.settings.provider_fallback_killswitch", True),
        patch("app.providers.audit.log", side_effect=capture_fallback),
        patch(
            "app.providers.openai_fallback.call_openai",
            new_callable=AsyncMock,
            return_value=__import__("app.providers.llm", fromlist=["LLMResponse"]).LLMResponse(
                **mock_openai_response
            ),
        ) as mock_openai,
    ):
        from app.providers import call_llm

        result = await call_llm(
            messages=[{"role": "user", "content": "Show me Nexon EV"}],
            tools=None,
            response_schema=IntentExtraction,
        )

    assert result.provider_used == "gpt-4o", f"Expected gpt-4o, got {result.provider_used}"
    assert "provider.fallback" in fallback_events, (
        f"Expected provider.fallback audit event. Got: {fallback_events}"
    )


# ---------------------------------------------------------------------------
# 9. Reserve vehicle gated path via Sales agent
# ---------------------------------------------------------------------------


async def test_reserve_vehicle_gated_path_via_sales_agent():
    """Sales agent with reserve_vehicle intent should return pending_confirmations."""
    from app.agents.sales.agent import SalesSubAgent

    state = _make_state(
        user_message="I want to reserve the Nexon EV now",
        extracted_intents=[
            {"name": "browse_models", "confidence": 0.80, "primary": False},
            {"name": "reserve_vehicle", "confidence": 0.92, "primary": True},
        ],
        extracted_entities={"model_id": "nexon_ev", "city": "Bengaluru"},
        active_sub_agents=["sales"],
    )

    agent = SalesSubAgent()
    output = await agent.invoke(state)

    assert len(output.pending_confirmations) > 0, (
        "Expected pending_confirmations for reserve_vehicle intent"
    )
    first_pending = output.pending_confirmations[0]
    assert first_pending.token, "Expected a non-empty gated token"
    assert first_pending.tool == "reserve_vehicle", (
        f"Expected tool=reserve_vehicle, got: {first_pending.tool}"
    )
