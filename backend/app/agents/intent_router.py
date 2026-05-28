"""Intent Router node for the Concierge LangGraph graph.

Calls call_llm with response_schema=IntentExtraction to extract intents and
entities from the user message. Computes active_sub_agents from the routing
table and emits an audit event.
"""

from __future__ import annotations

import time
from pathlib import Path

from app.audit import logger as audit
from app.graphs.state import ConciergeState, IntentExtraction, INTENT_TO_AGENTS


_PROMPT_PATH = Path(__file__).parent / "prompts" / "intent_router.md"


def _load_prompt() -> str:
    if _PROMPT_PATH.exists():
        return _PROMPT_PATH.read_text(encoding="utf-8")
    return (
        "You are the Intent Router for the Tata Motors Sales Concierge. "
        "Extract intents and entities from the user message and return "
        "a structured IntentExtraction JSON."
    )


async def run_intent_router(state: ConciergeState) -> dict:
    """Intent router node — extracts intents, entities, active sub-agents."""
    from app.providers import call_llm

    t0 = time.monotonic()
    user_message = state.get("user_message", "")
    session_id = state.get("session_id")
    turn_id = state.get("turn_id")

    system_prompt = _load_prompt()

    llm_response = await call_llm(
        messages=[
            {"role": "system", "content": system_prompt},
            {"role": "user", "content": user_message},
        ],
        tools=None,
        response_schema=IntentExtraction,
        temperature=0.2,
        state=dict(state),
    )

    # Parse the extraction
    structured = llm_response.structured or {}
    intents_raw: list[dict] = structured.get("intents", [])
    entities: dict = structured.get("entities", {})
    requires_auth: bool = structured.get("requires_authentication", False)

    # Compute active sub-agents (deduplicated, sorted for determinism)
    active: list[str] = sorted({
        agent
        for intent in intents_raw
        for agent in INTENT_TO_AGENTS.get(intent.get("name", ""), [])
    })

    latency_ms = int((time.monotonic() - t0) * 1000)

    await audit.log(
        "intent.extracted",
        session_id=session_id,
        turn_id=turn_id,
        latency_ms=latency_ms,
        payload={
            "intents": intents_raw,
            "entities": entities,
            "active_sub_agents": active,
            "requires_authentication": requires_auth,
            "provider_used": llm_response.provider_used,
        },
    )

    return {
        "extracted_intents": intents_raw,
        "extracted_entities": entities,
        "active_sub_agents": active,
        "provider_used": llm_response.provider_used,
        "latency_ms": {**state.get("latency_ms", {}), "intent_router": latency_ms},
    }
