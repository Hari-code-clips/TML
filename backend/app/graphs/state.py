"""LangGraph state schema and shared Pydantic models.

Authoritative source: examples/concierge_graph.py.
Extended with SynthesizerOutput and INTENT_TO_AGENTS routing table.
"""

from __future__ import annotations

from typing import Literal, TypedDict

from pydantic import BaseModel


# ---------------------------------------------------------------------------
# Shared Pydantic models
# ---------------------------------------------------------------------------


class Intent(BaseModel):
    name: Literal[
        # Existing (Phase A-C)
        "book_service",
        "book_test_drive",
        "browse_models",
        "compare_models",
        "configure_variant",
        "download_document",
        "draft_subscription",
        "ev_range_check",
        "ev_trip_plan",
        "exchange_car",
        "explain_invoice",
        "fetch_document",
        "find_charger",
        "get_emi",
        "get_insurance",
        "get_price",
        "lifestyle_quiz",
        "out_of_scope",
        "reserve_vehicle",
        "roadside_emergency",
        "rsa_dispatch",
        "service_status",
        "smalltalk",
        "subscription_quote",
        # Phase D (new — alphabetical)
        "accident_help",
        "carbon_summary",
        "check_recall",
        "check_warranty",
        "evaluate_exchange",
        "generate_family_visual",
        "home_charger_install",
        "loyalty_status",
        "manage_referrals",
        "pair_ira_app",
        "record_life_event",
        "request_loaner",
        "submit_documents",
        "submit_first_drive_feedback",
        "suggest_test_drive",
        "track_delivery",
        "upgrade_recommendation",
        # Phase I — Concierge Plus
        "view_plus_tiers",
        "subscribe_plus",
        "check_plus_status",
        "redeem_plus_benefit",
        "cancel_plus",
    ]
    confidence: float
    primary: bool


class IntentExtraction(BaseModel):
    intents: list[Intent]
    entities: dict
    requires_authentication: bool = False


class GatedAction(BaseModel):
    token: str
    tool: str
    summary: str
    expires_in_seconds: int = 300


class ToolCall(BaseModel):
    name: str
    args: dict
    result: dict | None
    error: str | None = None
    latency_ms: int
    reversibility: str


class NextAction(BaseModel):
    """A suggested next step the customer can take.

    Rendered in the UI as a tappable chip below the chat input. The label is
    short ("Calculate my EMI", "Book a test drive", "See insurance options"),
    the hint_text is what gets sent as the user's next turn if they tap it,
    and target_intent is a soft routing hint for the Concierge.
    """

    label: str
    hint_text: str
    target_intent: str | None = None


class SubAgentOutput(BaseModel):
    summary: str
    structured: dict
    visual_hint: str | None = None
    pending_confirmations: list[GatedAction] = []
    tool_calls_made: list[ToolCall] = []
    partial: bool = False
    # Sub-agents can propose contextual cross-sell actions; the synthesizer
    # picks the best 2-3 across all sub-agents for the final response.
    suggested_next_actions: list[NextAction] = []
    # Phase H — reasoning bullets surfaced to the frontend as "Thinking" trace
    thinking: list[str] = []  # 2-4 short reasoning steps (≤80 chars each)


class VisualPayload(BaseModel):
    type: str
    data: dict
    layout_hint: str = "right_panel"


class SynthesizerOutput(BaseModel):
    final_message: str
    visual_payload: VisualPayload | None = None
    # The 2-3 best chips to surface in the chat input.
    suggested_next_actions: list[NextAction] = []


# ---------------------------------------------------------------------------
# ConciergeState — the LangGraph graph state
# ---------------------------------------------------------------------------


class ConciergeState(TypedDict, total=False):
    # Inputs
    session_id: str
    customer_id: str | None
    turn_id: str
    user_message: str
    locale: str

    # Tab context — soft-weights the routing toward agents serving this tab
    # (spec §E.3). One of: explore | quote | test-drive | my-vehicle | service
    tab_context: str | None

    # Intent stage
    extracted_intents: list[dict]   # serialized Intent
    extracted_entities: dict

    # Dispatch stage
    active_sub_agents: list[str]
    sub_agent_outputs: dict[str, dict]  # name -> serialized SubAgentOutput

    # Synthesis stage
    final_message: str
    visual_payload: dict | None
    pending_confirmations: list[dict]
    suggested_next_actions: list[dict]   # serialized NextAction[]

    # Meta
    provider_used: str
    latency_ms: dict[str, int]


# ---------------------------------------------------------------------------
# Intent → sub-agent routing table
# ---------------------------------------------------------------------------

INTENT_TO_AGENTS: dict[str, list[str]] = {
    # Phase A-C (existing)
    "browse_models": ["sales"],
    "compare_models": ["sales"],
    "configure_variant": ["sales"],
    "get_price": ["sales"],
    "book_test_drive": ["sales", "test_drive_coach"],
    "reserve_vehicle": ["sales"],
    "get_emi": ["finance"],
    "get_insurance": ["finance"],
    "exchange_car": ["finance", "exchange_valuator"],
    "ev_range_check": ["ev_advisor"],
    "ev_trip_plan": ["ev_advisor"],
    "find_charger": ["ev_advisor"],
    "subscription_quote": ["subscription"],
    "draft_subscription": ["subscription"],
    "service_status": ["service"],
    "book_service": ["service"],
    "explain_invoice": ["service"],
    "fetch_document": ["documents"],
    "download_document": ["documents"],
    "roadside_emergency": ["roadside"],
    "rsa_dispatch": ["roadside"],
    "lifestyle_quiz": ["lifestyle_match"],
    "smalltalk": [],
    "out_of_scope": [],
    # Phase D (new)
    "accident_help": ["accident_helper"],
    "carbon_summary": ["carbon_coach"],
    "check_recall": ["recall_watch"],
    "check_warranty": ["warranty_watch"],
    "evaluate_exchange": ["exchange_valuator"],
    "generate_family_visual": ["visualizer"],
    "home_charger_install": ["home_charger"],
    "loyalty_status": ["loyalty_tier"],
    "manage_referrals": ["referral_concierge"],
    "pair_ira_app": ["app_pairing"],
    "record_life_event": ["family_lifecycle"],
    "request_loaner": ["loaner_coordinator"],
    "submit_documents": ["document_agent"],
    "submit_first_drive_feedback": ["first_drive"],
    "suggest_test_drive": ["test_drive_coach"],
    "track_delivery": ["delivery_tracker"],
    "upgrade_recommendation": ["upgrade_concierge"],
    # Phase I — Concierge Plus
    "view_plus_tiers":    ["concierge_plus"],
    "subscribe_plus":     ["concierge_plus"],
    "check_plus_status":  ["concierge_plus"],
    "redeem_plus_benefit": ["concierge_plus"],
    "cancel_plus":        ["concierge_plus"],
}
