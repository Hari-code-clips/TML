"""Turn API — submit a turn and stream SSE events back as the graph progresses."""

from __future__ import annotations

import asyncio
import json
import time
import uuid
from typing import AsyncGenerator

from fastapi import APIRouter, HTTPException, Request
from pydantic import BaseModel, Field, field_validator
from sqlalchemy import select
from sse_starlette.sse import EventSourceResponse

from app.audit import logger as audit
from app.db.models import Session, Turn
from app.db.session import AsyncSessionLocal
import structlog

from app.graphs.concierge import get_or_build_graph

log = structlog.get_logger(__name__)

router = APIRouter(prefix="/sessions", tags=["turns"])


import re as _re

def _strip_dangerous(value: str) -> str:
    """Remove HTML tags and control characters."""
    clean = _re.sub(r"<[^>]+>", "", value)
    clean = _re.sub(r"[\x00-\x08\x0b\x0c\x0e-\x1f\x7f]", "", clean)
    return clean.strip()


class TurnContext(BaseModel):
    """Optional context metadata sent from the frontend (spec §E.3)."""
    tab: str | None = None  # "explore" | "quote" | "test-drive" | "my-vehicle" | "service"


class TurnRequest(BaseModel):
    text: str = Field(..., max_length=4000)
    gated_confirmation_token: str | None = None
    context: TurnContext | None = None
    # Optional per-turn locale override (BCP-47, e.g. "hi-IN"). When set,
    # this wins over the session-level locale for THIS turn. Used by the
    # frontend LanguagePicker so the customer can flip languages mid-chat
    # without mutating the session row.
    locale: str | None = Field(default=None, max_length=10)

    @field_validator("text")
    @classmethod
    def sanitize_text(cls, v: str) -> str:
        return _strip_dangerous(v)


def _sse_event(event_type: str, data: dict) -> dict:
    """Format an SSE event dict for sse-starlette."""
    return {"event": event_type, "data": json.dumps(data, default=str)}


async def _stream_turn(
    session_id: str,
    payload: TurnRequest,
    request: Request,
) -> AsyncGenerator[dict, None]:
    """Generator that yields SSE events as the graph progresses.

    Event sequence (per ARCHITECTURE.md §8.1):
        turn.start → intent.extracted → subagent.started → subagent.complete
        → token.delta (chunked) → visual.payload → [gated.surfaced] → turn.complete
    """
    from app.graphs.state import ConciergeState

    # ------------------------------------------------------------------
    # Fetch session
    # ------------------------------------------------------------------
    async with AsyncSessionLocal() as db:
        result = await db.execute(select(Session).where(Session.id == session_id))
        session = result.scalar_one_or_none()

    if session is None:
        # Yield a JSON error event then stop — HTTP 404 can't be sent mid-stream
        yield _sse_event(
            "error", {"message": "Session not found", "code": 404}
        )
        return

    # ------------------------------------------------------------------
    # Persist user turn
    # ------------------------------------------------------------------
    turn_id = str(uuid.uuid4())
    t_global = time.monotonic()

    async with AsyncSessionLocal() as db:
        user_turn = Turn(
            id=turn_id,
            session_id=session_id,
            role="user",
            text=payload.text,
        )
        db.add(user_turn)
        await db.commit()

    await audit.log(
        "turn.start",
        session_id=session_id,
        turn_id=turn_id,
        payload={"text_len": len(payload.text)},
    )

    # ------------------------------------------------------------------
    # Event 1: turn.start
    # ------------------------------------------------------------------
    yield _sse_event("turn.start", {"turn_id": turn_id})

    # ------------------------------------------------------------------
    # Build initial ConciergeState
    # ------------------------------------------------------------------
    # Locale resolution: per-turn override > session default > en-IN.
    # When the customer flips the LanguagePicker, the frontend passes
    # `locale` on the turn body — that's authoritative for this turn.
    picker_locale = (payload.locale or session.locale or "en-IN").strip()

    # Auto-detect the language of the user's actual message via OpenAI.
    # If the detected language differs from the picker's locale, the
    # detected language wins for THIS turn — the Synthesizer reply renders
    # in the user's input language even if their picker is still on en-IN.
    # Failures fall back silently to the picker's locale.
    try:
        from app.providers.lang_id import detect_language

        detected_locale = await detect_language(payload.text)
    except Exception as exc:
        log.warning("lang_id.failed", error=str(exc))
        detected_locale = picker_locale

    auto_overridden = detected_locale != picker_locale
    effective_locale = detected_locale if auto_overridden else picker_locale

    if auto_overridden:
        # Surface the detection to the UI so it can flash a "Detected …"
        # hint (and the frontend LanguagePicker can flip too).
        yield _sse_event(
            "language.detected",
            {
                "picker_locale": picker_locale,
                "detected_locale": detected_locale,
                "auto_overridden": True,
            },
        )
        await audit.log(
            "language.detected",
            session_id=session_id,
            turn_id=turn_id,
            payload={
                "picker_locale": picker_locale,
                "detected_locale": detected_locale,
            },
        )

    initial_state: ConciergeState = {
        "session_id": session_id,
        "customer_id": session.customer_id,
        "turn_id": turn_id,
        "user_message": payload.text,
        "locale": effective_locale,
        "latency_ms": {},
        # Tab context from the frontend (spec §E.3) — soft-weights routing
        "tab_context": payload.context.tab if payload.context else None,
    }

    if payload.gated_confirmation_token:
        initial_state["extracted_entities"] = {
            "gated_confirmation_token": payload.gated_confirmation_token,
        }

    # ------------------------------------------------------------------
    # Run LangGraph via astream and emit SSE events per node
    # ------------------------------------------------------------------
    graph = await get_or_build_graph()
    config = {"configurable": {"thread_id": session_id}}

    # Track state accumulation across node updates
    accumulated_state: dict = dict(initial_state)

    try:
        # astream with stream_mode="updates" yields {node_name: node_output} dicts
        async for chunk in graph.astream(
            initial_state, config=config, stream_mode="updates"
        ):
            # Check for client disconnect
            if await request.is_disconnected():
                log.warning(
                    "sse_client_disconnected",
                    session_id=session_id,
                    turn_id=turn_id,
                )
                return

            # chunk is a dict mapping node_name -> node_output
            for node_name, node_output in chunk.items():
                # Merge node output into accumulated state
                accumulated_state.update(node_output)

                if node_name == "intent_router":
                    intents = node_output.get("extracted_intents", [])
                    entities = node_output.get("extracted_entities", {})
                    active_agents = node_output.get("active_sub_agents", [])

                    yield _sse_event(
                        "intent.extracted",
                        {
                            "intents": intents,
                            "entities": entities,
                            "active_sub_agents": active_agents,
                        },
                    )

                    # Emit subagent.started for each active sub-agent
                    for agent_name in active_agents:
                        yield _sse_event("subagent.started", {"name": agent_name})

                elif node_name == "dispatch":
                    sub_agent_outputs: dict = node_output.get("sub_agent_outputs", {})
                    for agent_name, output in sub_agent_outputs.items():
                        # Phase H — emit thinking bullets before subagent.complete
                        thinking_bullets: list[str] = output.get("thinking", [])
                        for idx, bullet in enumerate(thinking_bullets):
                            yield _sse_event(
                                "agent.thinking",
                                {
                                    "name": agent_name,
                                    "bullet": bullet,
                                    "index": idx,
                                    "total": len(thinking_bullets),
                                },
                            )
                            await asyncio.sleep(0.4)

                        yield _sse_event(
                            "subagent.complete",
                            {
                                "name": agent_name,
                                "output": {
                                    "summary": output.get("summary", ""),
                                    "structured": output.get("structured", {}),
                                    "visual_hint": output.get("visual_hint"),
                                    "pending_confirmations": output.get(
                                        "pending_confirmations", []
                                    ),
                                    "thinking": thinking_bullets,
                                },
                            },
                        )

                elif node_name == "synthesizer":
                    # Synthesizer node is done — we'll emit tokens + visual below
                    pass

    except Exception as exc:
        log.error(
            "sse_graph_error",
            error=str(exc),
            session_id=session_id,
            turn_id=turn_id,
        )
        yield _sse_event("error", {"message": str(exc), "code": 500})
        return

    # ------------------------------------------------------------------
    # Extract final results from accumulated state
    # ------------------------------------------------------------------
    final_message: str = accumulated_state.get("final_message", "")
    visual_payload: dict | None = accumulated_state.get("visual_payload")
    pending_confirmations: list[dict] = accumulated_state.get(
        "pending_confirmations", []
    )
    suggested_next_actions: list[dict] = accumulated_state.get(
        "suggested_next_actions", []
    )
    provider_used: str = accumulated_state.get("provider_used", "mock")
    latency_ms_map: dict = accumulated_state.get("latency_ms", {})

    # ------------------------------------------------------------------
    # Stream token.delta events (chunk the final message)
    # ------------------------------------------------------------------
    if final_message:
        words = final_message.split()
        chunk_size = 3  # 2-4 words per chunk, use 3
        for i in range(0, len(words), chunk_size):
            if await request.is_disconnected():
                return
            chunk = " ".join(words[i : i + chunk_size])
            # Add trailing space except on the last chunk
            if i + chunk_size < len(words):
                chunk += " "
            yield _sse_event("token.delta", {"text": chunk})
            await asyncio.sleep(0.02)

    # ------------------------------------------------------------------
    # visual.payload event
    # ------------------------------------------------------------------
    if visual_payload:
        if await request.is_disconnected():
            return
        yield _sse_event("visual.payload", visual_payload)

    # ------------------------------------------------------------------
    # gated.surfaced event (if any pending confirmations)
    # ------------------------------------------------------------------
    for confirmation in pending_confirmations:
        if await request.is_disconnected():
            return
        if isinstance(confirmation, dict):
            yield _sse_event("gated.surfaced", confirmation)
        else:
            yield _sse_event("gated.surfaced", confirmation.model_dump())

    # ------------------------------------------------------------------
    # Persist concierge turn
    # ------------------------------------------------------------------
    total_latency_ms = int((time.monotonic() - t_global) * 1000)
    concierge_turn_id = str(uuid.uuid4())

    async with AsyncSessionLocal() as db:
        concierge_turn = Turn(
            id=concierge_turn_id,
            session_id=session_id,
            role="concierge",
            text=final_message,
            visual_payload=visual_payload,
            provider_used=provider_used,
            latency_ms=latency_ms_map,
        )
        db.add(concierge_turn)
        await db.commit()

    # ------------------------------------------------------------------
    # turn.complete event
    # ------------------------------------------------------------------
    yield _sse_event(
        "turn.complete",
        {
            "turn_id": concierge_turn_id,
            "final_message": final_message,
            "visual_payload": visual_payload,
            "provider_used": provider_used,
            "latency_ms": {**latency_ms_map, "total": total_latency_ms},
            "pending_confirmations": pending_confirmations,
            "suggested_next_actions": suggested_next_actions,
        },
    )


@router.post("/{session_id}/turns")
async def submit_turn(
    session_id: str, payload: TurnRequest, request: Request
) -> EventSourceResponse:
    """M4 SSE streaming turn endpoint.

    Returns Server-Sent Events streaming the events in ARCHITECTURE.md §8.1.
    """
    return EventSourceResponse(
        _stream_turn(session_id, payload, request),
        headers={
            "Cache-Control": "no-cache",
            "X-Accel-Buffering": "no",
        },
    )
