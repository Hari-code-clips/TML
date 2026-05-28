"""Intent Router node for the Concierge LangGraph graph.

Calls call_llm with response_schema=IntentExtraction to extract intents and
entities from the user message. Computes active_sub_agents from the routing
table and emits an audit event.

Phase E extension (spec §E.3, §E.8):
  When `tab_context` is present in state, soft-weight routing scores:
    - Agents serving the current tab: multiply score by 1.5
    - Agents not on the current tab: multiply score by 0.7
  This biases (not overrides) the LLM intent extraction toward context-
  appropriate agents without breaking cross-tab intents.
"""

from __future__ import annotations

import time
from pathlib import Path

from app.audit import logger as audit
from app.graphs.state import ConciergeState, IntentExtraction, INTENT_TO_AGENTS


_PROMPT_PATH = Path(__file__).parent / "prompts" / "intent_router.md"

# ---------------------------------------------------------------------------
# Tab → agents mapping for soft-weighting (spec §E.8)
# ---------------------------------------------------------------------------

TAB_AGENTS: dict[str, set[str]] = {
    "explore": {
        "sales", "lifestyle_match", "visualizer", "ev_advisor",
    },
    "quote": {
        "finance", "subscription", "exchange_valuator",
    },
    "test-drive": {
        "sales", "test_drive_coach",
    },
    "my-vehicle": {
        "documents", "document_agent", "ev_advisor", "first_drive",
        "app_pairing", "home_charger", "warranty_watch", "upgrade_concierge",
        "carbon_coach", "family_lifecycle", "loyalty_tier", "referral_concierge",
    },
    "service": {
        "service", "recall_watch", "loaner_coordinator",
        "accident_helper", "roadside",
    },
    "admin": set(),
}

# Weight factors (spec §E.8)
_WEIGHT_ON_TAB = 1.5
_WEIGHT_OFF_TAB = 0.7


def _load_prompt() -> str:
    if _PROMPT_PATH.exists():
        return _PROMPT_PATH.read_text(encoding="utf-8")
    return (
        "You are the Intent Router for the Tata Motors Sales Concierge. "
        "Extract intents and entities from the user message and return "
        "a structured IntentExtraction JSON."
    )


def _apply_tab_weighting(
    intents_raw: list[dict],
    tab_context: str | None,
) -> list[dict]:
    """Multiply confidence scores by tab-context weight factors.

    This is a soft signal — it biases the final active-agent selection
    toward agents serving the current tab without overriding the LLM.
    The returned intents list is a new list with updated confidence values.
    """
    if not tab_context:
        return intents_raw

    tab_agents = TAB_AGENTS.get(tab_context, set())
    result: list[dict] = []

    for intent in intents_raw:
        intent_name = intent.get("name", "")
        agents_for_intent = set(INTENT_TO_AGENTS.get(intent_name, []))
        on_tab = bool(agents_for_intent & tab_agents)

        weight = _WEIGHT_ON_TAB if on_tab else _WEIGHT_OFF_TAB
        # Clamp to [0.0, 1.0] after weighting
        raw_conf = float(intent.get("confidence", 0.5))
        weighted_conf = min(1.0, max(0.0, raw_conf * weight))

        result.append({**intent, "confidence": weighted_conf})

    return result


async def run_intent_router(state: ConciergeState) -> dict:
    """Intent router node — extracts intents, entities, active sub-agents.

    Applies tab-context soft weighting when `tab_context` is present in state.
    """
    from app.providers import call_llm

    t0 = time.monotonic()
    user_message = state.get("user_message", "")
    session_id = state.get("session_id")
    turn_id = state.get("turn_id")
    tab_context: str | None = state.get("tab_context")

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

    # Apply tab-context soft weighting (spec §E.8)
    intents_weighted = _apply_tab_weighting(intents_raw, tab_context)

    # Compute active sub-agents from weighted intents (deduplicated, sorted)
    # Only include agents from intents whose weighted confidence > 0.3
    active: list[str] = sorted({
        agent
        for intent in intents_weighted
        if float(intent.get("confidence", 0)) > 0.3
        for agent in INTENT_TO_AGENTS.get(intent.get("name", ""), [])
    })

    # Fallback: if weighting zeroed out all agents but there were intents, keep top agent
    if not active and intents_weighted:
        top_intent = max(intents_weighted, key=lambda i: float(i.get("confidence", 0)))
        top_agents = INTENT_TO_AGENTS.get(top_intent.get("name", ""), [])
        active = list(top_agents[:1])

    latency_ms = int((time.monotonic() - t0) * 1000)

    await audit.log(
        "intent.extracted",
        session_id=session_id,
        turn_id=turn_id,
        latency_ms=latency_ms,
        payload={
            "intents": intents_weighted,
            "entities": entities,
            "active_sub_agents": active,
            "requires_authentication": requires_auth,
            "provider_used": llm_response.provider_used,
            "tab_context": tab_context,
        },
    )

    return {
        "extracted_intents": intents_weighted,
        "extracted_entities": entities,
        "active_sub_agents": active,
        "provider_used": llm_response.provider_used,
        "latency_ms": {**state.get("latency_ms", {}), "intent_router": latency_ms},
    }
