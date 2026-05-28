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
        "browse_models", "compare_models", "configure_variant",
        "get_price", "get_emi", "get_insurance", "exchange_car",
        "ev_range_check", "ev_trip_plan", "find_charger",
        "book_test_drive", "reserve_vehicle",
        "subscription_quote", "draft_subscription",
        "service_status", "book_service", "explain_invoice",
        "fetch_document", "download_document",
        "roadside_emergency", "rsa_dispatch",
        "lifestyle_quiz",
        "smalltalk", "out_of_scope",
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


class SubAgentOutput(BaseModel):
    summary: str
    structured: dict
    visual_hint: str | None = None
    pending_confirmations: list[GatedAction] = []
    tool_calls_made: list[ToolCall] = []
    partial: bool = False


class VisualPayload(BaseModel):
    type: str
    data: dict
    layout_hint: str = "right_panel"


class SynthesizerOutput(BaseModel):
    final_message: str
    visual_payload: VisualPayload | None = None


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

    # Meta
    provider_used: str
    latency_ms: dict[str, int]


# ---------------------------------------------------------------------------
# Intent → sub-agent routing table
# ---------------------------------------------------------------------------

INTENT_TO_AGENTS: dict[str, list[str]] = {
    "browse_models": ["sales"],
    "compare_models": ["sales"],
    "configure_variant": ["sales"],
    "get_price": ["sales"],
    "book_test_drive": ["sales"],
    "reserve_vehicle": ["sales"],
    "get_emi": ["finance"],
    "get_insurance": ["finance"],
    "exchange_car": ["finance"],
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
}
