"""Standalone agent endpoints — Phase H.3.

GET  /api/agents               — list all sub-agents with metadata
POST /api/agents/{name}/turns  — direct single-agent SSE turn (bypasses router + dispatch)
"""

from __future__ import annotations

import asyncio
import json
import time
import uuid
from typing import AsyncGenerator

from fastapi import APIRouter, HTTPException, Request
from pydantic import BaseModel, Field, field_validator
from sse_starlette.sse import EventSourceResponse

from app.audit import logger as audit
from app.config import settings
import structlog
import re as _re

log = structlog.get_logger(__name__)

router = APIRouter(prefix="/agents", tags=["agents"])


def _strip_dangerous(value: str) -> str:
    clean = _re.sub(r"<[^>]+>", "", value)
    clean = _re.sub(r"[\x00-\x08\x0b\x0c\x0e-\x1f\x7f]", "", clean)
    return clean.strip()


class AgentTurnRequest(BaseModel):
    text: str = Field(..., max_length=4000)

    @field_validator("text")
    @classmethod
    def sanitize_text(cls, v: str) -> str:
        return _strip_dangerous(v)


def _sse_event(event_type: str, data: dict) -> dict:
    return {"event": event_type, "data": json.dumps(data, default=str)}


# ---------------------------------------------------------------------------
# GET /api/agents — catalog listing
# ---------------------------------------------------------------------------

@router.get("")
async def list_agents() -> list[dict]:
    """Return all registered sub-agents with display metadata."""
    from app.agents.registry import SUB_AGENT_REGISTRY, SUB_AGENT_CATALOG

    results: list[dict] = []
    for name, agent in SUB_AGENT_REGISTRY.items():
        catalog_entry = SUB_AGENT_CATALOG.get(name, {})
        results.append({
            "name": name,
            "display_name": catalog_entry.get("display_name", name.replace("_", " ").title()),
            "charter": catalog_entry.get("charter", f"Specialist agent for {name.replace('_', ' ')} queries."),
            "lifecycle_stage": catalog_entry.get("lifecycle_stage", "owner"),
            "icon": catalog_entry.get("icon", "smart_toy"),
            "tools": list(agent.tools),
        })

    # Sort by lifecycle stage order then name
    _stage_order = {"research": 0, "purchase": 1, "buyer": 2, "owner": 3, "loyalist": 4, "meta": 5}
    results.sort(key=lambda a: (_stage_order.get(a["lifecycle_stage"], 99), a["name"]))
    return results


# ---------------------------------------------------------------------------
# POST /api/agents/{name}/turns — direct agent SSE stream
# ---------------------------------------------------------------------------

async def _stream_agent_turn(
    agent_name: str,
    payload: AgentTurnRequest,
    request: Request,
) -> AsyncGenerator[dict, None]:
    """Run a single named sub-agent directly and stream SSE events.

    Skips the intent router and dispatch node. Uses the same event sequence
    as the regular turns endpoint so the frontend stream-client reuses.
    """
    from app.agents.registry import SUB_AGENT_REGISTRY
    from app.graphs.state import ConciergeState

    agent = SUB_AGENT_REGISTRY.get(agent_name)
    if agent is None:
        yield _sse_event("error", {"message": f"Agent '{agent_name}' not found.", "code": 404})
        return

    turn_id = str(uuid.uuid4())
    session_id = f"agent-direct-{agent_name}-{turn_id[:8]}"
    t_global = time.monotonic()

    await audit.log(
        "agent.direct.start",
        agent=agent_name,
        turn_id=turn_id,
        payload={"text_len": len(payload.text)},
    )

    yield _sse_event("turn.start", {"turn_id": turn_id})

    # Build a minimal state with this single agent active
    state: ConciergeState = {
        "session_id": session_id,
        "customer_id": None,
        "turn_id": turn_id,
        "user_message": payload.text,
        "locale": "en-IN",
        "active_sub_agents": [agent_name],
        "extracted_intents": [],
        "extracted_entities": {},
        "latency_ms": {},
    }

    # Emit intent.extracted with just this agent
    yield _sse_event(
        "intent.extracted",
        {
            "intents": [],
            "entities": {},
            "active_sub_agents": [agent_name],
        },
    )
    yield _sse_event("subagent.started", {"name": agent_name})

    if await request.is_disconnected():
        return

    # Run the agent directly
    t0 = time.monotonic()
    try:
        result = await asyncio.wait_for(agent.invoke(state), timeout=10.0)
        latency_ms = int((time.monotonic() - t0) * 1000)
    except asyncio.TimeoutError:
        yield _sse_event("error", {"message": f"Agent {agent_name} timed out.", "code": 504})
        return
    except Exception as exc:
        log.error("agent.direct.error", agent=agent_name, error=str(exc))
        yield _sse_event("error", {"message": str(exc), "code": 500})
        return

    # Emit thinking bullets (Phase H)
    for idx, bullet in enumerate(result.thinking):
        if await request.is_disconnected():
            return
        yield _sse_event(
            "agent.thinking",
            {
                "name": agent_name,
                "bullet": bullet,
                "index": idx,
                "total": len(result.thinking),
            },
        )
        await asyncio.sleep(0.4)

    # Emit subagent.complete
    yield _sse_event(
        "subagent.complete",
        {
            "name": agent_name,
            "output": {
                "summary": result.summary,
                "structured": result.structured,
                "visual_hint": result.visual_hint,
                "pending_confirmations": [p.model_dump() for p in result.pending_confirmations],
                "thinking": result.thinking,
            },
        },
    )

    if await request.is_disconnected():
        return

    # Build final message from summary
    final_message = result.summary or f"The {agent_name} agent has processed your request."

    # Stream token.delta events
    words = final_message.split()
    chunk_size = 3
    for i in range(0, len(words), chunk_size):
        if await request.is_disconnected():
            return
        chunk = " ".join(words[i : i + chunk_size])
        if i + chunk_size < len(words):
            chunk += " "
        yield _sse_event("token.delta", {"text": chunk})
        await asyncio.sleep(0.02)

    # Emit visual.payload if available
    if result.visual_hint:
        # Build a minimal visual payload
        visual_payload = {
            "type": result.visual_hint,
            "data": result.structured,
            "layout_hint": "right_panel",
        }
        if await request.is_disconnected():
            return
        yield _sse_event("visual.payload", visual_payload)

    # Gated confirmations
    for confirmation in result.pending_confirmations:
        if await request.is_disconnected():
            return
        yield _sse_event("gated.surfaced", confirmation.model_dump())

    total_latency_ms = int((time.monotonic() - t_global) * 1000)

    yield _sse_event(
        "turn.complete",
        {
            "turn_id": turn_id,
            "final_message": final_message,
            "visual_payload": {
                "type": result.visual_hint,
                "data": result.structured,
                "layout_hint": "right_panel",
            } if result.visual_hint else None,
            "provider_used": settings.provider_primary if not settings.provider_use_mocks else "mock",
            "latency_ms": {"total": total_latency_ms, agent_name: latency_ms},
            "pending_confirmations": [p.model_dump() for p in result.pending_confirmations],
            "suggested_next_actions": [a.model_dump() for a in result.suggested_next_actions],
        },
    )


@router.post("/{agent_name}/turns")
async def submit_agent_turn(
    agent_name: str,
    payload: AgentTurnRequest,
    request: Request,
) -> EventSourceResponse:
    """Direct single-agent SSE turn — bypasses intent router and dispatch."""
    from app.agents.registry import SUB_AGENT_REGISTRY

    if agent_name not in SUB_AGENT_REGISTRY:
        raise HTTPException(status_code=404, detail=f"Agent '{agent_name}' not found.")

    return EventSourceResponse(
        _stream_agent_turn(agent_name, payload, request),
        headers={
            "Cache-Control": "no-cache",
            "X-Accel-Buffering": "no",
        },
    )
