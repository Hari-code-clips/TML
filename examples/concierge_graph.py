"""
Reference implementation of the Concierge LangGraph state graph.

This file is *authoritative* for the graph shape. Claude Code may copy this
into backend/app/graphs/concierge.py and fill in the helpers, but should NOT
change the node structure or the state schema.

The pattern: 3 nodes (intent_router -> dispatch -> synthesizer), parallel
sub-agent fan-out inside dispatch, single Synthesizer output, full streaming.
"""

from __future__ import annotations

import asyncio
from typing import TypedDict, Literal
from pydantic import BaseModel
from langgraph.graph import StateGraph, END
from langgraph.checkpoint.postgres.aio import AsyncPostgresSaver


# ----- State -----------------------------------------------------------------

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
    summary: str            # human-readable, shown to user in confirmation prompt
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


# ----- Routing table ---------------------------------------------------------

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
    "smalltalk": [],
    "out_of_scope": [],
}


# ----- Nodes -----------------------------------------------------------------

async def run_intent_router(state: ConciergeState) -> dict:
    """Calls Gemini (or fallback) with structured output to extract intents."""
    # Real implementation:
    # from app.providers import call_llm
    # from app.agents.intent_router import INTENT_ROUTER_PROMPT
    #
    # extraction = await call_llm(
    #     messages=[
    #         {"role": "system", "content": INTENT_ROUTER_PROMPT},
    #         {"role": "user", "content": state["user_message"]},
    #     ],
    #     tools=None,
    #     response_schema=IntentExtraction,
    # )

    # Stub for reference:
    extraction = IntentExtraction(intents=[], entities={}, requires_authentication=False)

    active = sorted({
        agent
        for intent in extraction.intents
        for agent in INTENT_TO_AGENTS.get(intent.name, [])
    })

    return {
        "extracted_intents": [i.model_dump() for i in extraction.intents],
        "extracted_entities": extraction.entities,
        "active_sub_agents": active,
    }


# Registry of sub-agents. Populated at startup from app.agents.*
SUB_AGENT_REGISTRY: dict[str, "SubAgent"] = {}


async def run_parallel_dispatch(state: ConciergeState) -> dict:
    """Runs all active sub-agents concurrently with timeouts."""
    if not state.get("active_sub_agents"):
        return {"sub_agent_outputs": {}}

    async def invoke_with_timeout(name: str) -> tuple[str, SubAgentOutput]:
        agent = SUB_AGENT_REGISTRY[name]
        try:
            result = await asyncio.wait_for(agent.invoke(state), timeout=8.0)
            return name, result
        except asyncio.TimeoutError:
            return name, SubAgentOutput(
                summary=f"{name} timed out",
                structured={},
                partial=True,
            )
        except Exception as exc:
            return name, SubAgentOutput(
                summary=f"{name} failed: {exc}",
                structured={"error": str(exc)},
                partial=True,
            )

    results = await asyncio.gather(
        *[invoke_with_timeout(n) for n in state["active_sub_agents"]]
    )

    return {
        "sub_agent_outputs": {name: out.model_dump() for name, out in results},
    }


async def run_synthesizer(state: ConciergeState) -> dict:
    """Composes one coherent reply from sub-agent outputs."""
    # Real implementation streams tokens via SSE rather than batching.
    # from app.providers import call_llm_streaming
    # from app.agents.synthesizer import SYNTHESIZER_PROMPT
    #
    # async for delta in call_llm_streaming(
    #     messages=[
    #         {"role": "system", "content": SYNTHESIZER_PROMPT},
    #         {"role": "user", "content": state["user_message"]},
    #         {"role": "user", "content": format_sub_agent_outputs(state)},
    #     ],
    # ):
    #     emit_sse("token.delta", {"text": delta})

    # Stub for reference:
    pending = []
    visual_payload = None
    for name, output in state.get("sub_agent_outputs", {}).items():
        pending.extend(output.get("pending_confirmations", []))
        if output.get("visual_hint") and not visual_payload:
            visual_payload = {
                "type": output["visual_hint"],
                "data": output.get("structured", {}),
                "layout_hint": "right_panel",
            }

    return {
        "final_message": "[reply composed from sub-agent outputs]",
        "visual_payload": visual_payload,
        "pending_confirmations": pending,
    }


# ----- Graph construction ----------------------------------------------------

def build_concierge_graph(checkpointer=None):
    """
    Builds and compiles the Concierge graph.

    DO NOT change the node structure. The contract is:
      START -> intent_router -> dispatch -> synthesizer -> END

    If you need additional logic, put it inside one of these three nodes,
    or push it down into a sub-agent or tool.
    """
    graph = StateGraph(ConciergeState)

    graph.add_node("intent_router", run_intent_router)
    graph.add_node("dispatch", run_parallel_dispatch)
    graph.add_node("synthesizer", run_synthesizer)

    graph.set_entry_point("intent_router")
    graph.add_edge("intent_router", "dispatch")
    graph.add_edge("dispatch", "synthesizer")
    graph.add_edge("synthesizer", END)

    return graph.compile(checkpointer=checkpointer)


# ----- Application bootstrap -------------------------------------------------

async def build_app_graph(database_url: str):
    """
    Production helper — wires the Postgres checkpointer.

    Use this from FastAPI lifespan to construct the singleton graph.
    """
    async with AsyncPostgresSaver.from_conn_string(database_url) as checkpointer:
        await checkpointer.setup()  # creates the checkpoint tables if absent
        return build_concierge_graph(checkpointer=checkpointer)
