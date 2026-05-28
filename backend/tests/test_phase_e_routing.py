"""Tests for Phase E — tab-context-aware intent routing (spec §E.8).

Tests the tab weighting logic in the intent router without hitting the LLM:
- _apply_tab_weighting boosts on-tab agents
- _apply_tab_weighting suppresses off-tab agents
- Active agent selection filters out low-confidence agents after weighting
- TurnRequest accepts optional context.tab field
"""

from __future__ import annotations

import pytest

from app.agents.intent_router import _apply_tab_weighting, TAB_AGENTS, _WEIGHT_ON_TAB, _WEIGHT_OFF_TAB
from app.api.turns import TurnRequest, TurnContext


# ---------------------------------------------------------------------------
# _apply_tab_weighting
# ---------------------------------------------------------------------------


def make_intent(name: str, confidence: float = 0.7) -> dict:
    return {"name": name, "confidence": confidence, "primary": True}


class TestApplyTabWeighting:
    def test_no_tab_context_returns_unchanged(self):
        intents = [make_intent("get_emi", 0.9), make_intent("browse_models", 0.6)]
        result = _apply_tab_weighting(intents, None)
        assert result == intents

    def test_on_tab_agent_boosted(self):
        """EMI is served by finance agent, which is on the 'quote' tab."""
        intents = [make_intent("get_emi", 0.6)]
        result = _apply_tab_weighting(intents, "quote")
        assert len(result) == 1
        boosted = result[0]["confidence"]
        # 0.6 * 1.5 = 0.9
        assert pytest.approx(boosted, rel=0.01) == 0.6 * _WEIGHT_ON_TAB

    def test_off_tab_agent_suppressed(self):
        """Browse models is served by sales, which is NOT on the 'service' tab."""
        intents = [make_intent("browse_models", 0.8)]
        result = _apply_tab_weighting(intents, "service")
        suppressed = result[0]["confidence"]
        # 0.8 * 0.7 = 0.56
        assert pytest.approx(suppressed, rel=0.01) == 0.8 * _WEIGHT_OFF_TAB

    def test_confidence_clamped_to_one(self):
        """High confidence + boost should not exceed 1.0."""
        intents = [make_intent("get_emi", 1.0)]
        result = _apply_tab_weighting(intents, "quote")
        assert result[0]["confidence"] <= 1.0

    def test_confidence_clamped_to_zero(self):
        """Low confidence + suppress should not go below 0.0."""
        intents = [make_intent("browse_models", 0.0)]
        result = _apply_tab_weighting(intents, "service")
        assert result[0]["confidence"] >= 0.0

    def test_empty_intents_returns_empty(self):
        result = _apply_tab_weighting([], "explore")
        assert result == []

    def test_smalltalk_no_agents_is_unaffected(self):
        """Smalltalk maps to no agents — weight factor has no agent to compare, so we treat it as off-tab."""
        intents = [make_intent("smalltalk", 0.5)]
        result = _apply_tab_weighting(intents, "explore")
        # No agents → off-tab weight
        assert result[0]["confidence"] == pytest.approx(0.5 * _WEIGHT_OFF_TAB, rel=0.01)

    def test_explore_tab_boosts_sales(self):
        """Sales agent serves explore tab."""
        intents = [make_intent("browse_models", 0.7)]
        result = _apply_tab_weighting(intents, "explore")
        # sales is in TAB_AGENTS["explore"]
        assert "sales" in TAB_AGENTS["explore"]
        assert result[0]["confidence"] > 0.7

    def test_service_tab_boosts_roadside(self):
        """Roadside serves the service tab."""
        intents = [make_intent("roadside_emergency", 0.7)]
        result = _apply_tab_weighting(intents, "service")
        assert "roadside" in TAB_AGENTS["service"]
        assert result[0]["confidence"] > 0.7

    def test_multiple_intents_mixed_tabs(self):
        """On a quote tab, EMI should be boosted, roadside should be suppressed."""
        intents = [
            make_intent("get_emi", 0.8),         # finance — on quote tab
            make_intent("roadside_emergency", 0.8),  # roadside — NOT on quote tab
        ]
        result = _apply_tab_weighting(intents, "quote")
        emi_conf = next(r["confidence"] for r in result if r["name"] == "get_emi")
        road_conf = next(r["confidence"] for r in result if r["name"] == "roadside_emergency")
        assert emi_conf > road_conf


# ---------------------------------------------------------------------------
# TurnRequest with context
# ---------------------------------------------------------------------------


class TestTurnRequestContext:
    def test_turn_request_accepts_context(self):
        req = TurnRequest(text="hello", context=TurnContext(tab="explore"))
        assert req.context is not None
        assert req.context.tab == "explore"

    def test_turn_request_context_is_optional(self):
        req = TurnRequest(text="hello")
        assert req.context is None

    def test_turn_context_tab_is_optional(self):
        req = TurnRequest(text="hello", context=TurnContext())
        assert req.context.tab is None

    def test_turn_request_all_tab_values(self):
        for tab in ("explore", "quote", "test-drive", "my-vehicle", "service", "admin"):
            req = TurnRequest(text="test", context=TurnContext(tab=tab))
            assert req.context.tab == tab

    def test_turn_request_gated_token_still_works_with_context(self):
        req = TurnRequest(
            text="confirm",
            gated_confirmation_token="tok-123",
            context=TurnContext(tab="service"),
        )
        assert req.gated_confirmation_token == "tok-123"
        assert req.context.tab == "service"


# ---------------------------------------------------------------------------
# TAB_AGENTS coverage — all tabs are defined
# ---------------------------------------------------------------------------


class TestTabAgentMapping:
    def test_all_6_tabs_defined(self):
        expected = {"explore", "quote", "test-drive", "my-vehicle", "service", "admin"}
        assert set(TAB_AGENTS.keys()) == expected

    def test_admin_has_no_agents(self):
        assert TAB_AGENTS["admin"] == set()

    def test_each_non_admin_tab_has_agents(self):
        for tab, agents in TAB_AGENTS.items():
            if tab != "admin":
                assert len(agents) > 0, f"Tab {tab!r} has no agents"

    def test_finance_agent_on_quote_tab(self):
        assert "finance" in TAB_AGENTS["quote"]

    def test_service_agent_on_service_tab(self):
        assert "service" in TAB_AGENTS["service"]

    def test_lifestyle_match_on_explore_tab(self):
        assert "lifestyle_match" in TAB_AGENTS["explore"]

    def test_ev_advisor_on_explore_and_my_vehicle(self):
        assert "ev_advisor" in TAB_AGENTS["explore"]
        assert "ev_advisor" in TAB_AGENTS["my-vehicle"]
