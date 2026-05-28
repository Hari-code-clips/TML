"""Turn API — submit a turn, run the Concierge graph, return JSON response."""

from __future__ import annotations

import time
import uuid

from fastapi import APIRouter, HTTPException
from pydantic import BaseModel
from sqlalchemy import select

from app.audit import logger as audit
from app.db.models import Session, Turn
from app.db.session import AsyncSessionLocal
from app.graphs.concierge import get_or_build_graph

router = APIRouter(prefix="/sessions", tags=["turns"])


class TurnRequest(BaseModel):
    text: str
    gated_confirmation_token: str | None = None


@router.post("/{session_id}/turns")
async def submit_turn(session_id: str, payload: TurnRequest) -> dict:
    """M3 non-streaming turn endpoint.

    Flow:
    1. Persist user turn row.
    2. Build ConciergeState with session context.
    3. audit.log('turn.start').
    4. Run the LangGraph graph (awaits full result).
    5. Persist concierge turn row.
    6. Return structured JSON response.
    """
    from app.graphs.state import ConciergeState

    # -------------------------------------------------------------------
    # Fetch session
    # -------------------------------------------------------------------
    async with AsyncSessionLocal() as db:
        result = await db.execute(
            select(Session).where(Session.id == session_id)
        )
        session = result.scalar_one_or_none()

    if session is None:
        raise HTTPException(status_code=404, detail="Session not found")

    # -------------------------------------------------------------------
    # Persist user turn
    # -------------------------------------------------------------------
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

    # -------------------------------------------------------------------
    # Build initial ConciergeState
    # -------------------------------------------------------------------
    initial_state: ConciergeState = {
        "session_id": session_id,
        "customer_id": session.customer_id,
        "turn_id": turn_id,
        "user_message": payload.text,
        "locale": session.locale or "en-IN",
        "latency_ms": {},
    }

    if payload.gated_confirmation_token:
        # Pass through for tool re-execution in subsequent turns
        initial_state["extracted_entities"] = {
            "gated_confirmation_token": payload.gated_confirmation_token,
        }

    # -------------------------------------------------------------------
    # Run LangGraph
    # -------------------------------------------------------------------
    graph = await get_or_build_graph()

    config = {"configurable": {"thread_id": session_id}}
    final_state = await graph.ainvoke(initial_state, config=config)

    # -------------------------------------------------------------------
    # Extract results
    # -------------------------------------------------------------------
    final_message: str = final_state.get("final_message", "")
    visual_payload: dict | None = final_state.get("visual_payload")
    pending_confirmations: list[dict] = final_state.get("pending_confirmations", [])
    extracted_intents: list[dict] = final_state.get("extracted_intents", [])
    active_sub_agents: list[str] = final_state.get("active_sub_agents", [])
    provider_used: str = final_state.get("provider_used", "mock")
    latency_ms_map: dict = final_state.get("latency_ms", {})

    total_latency_ms = int((time.monotonic() - t_global) * 1000)

    # -------------------------------------------------------------------
    # Persist concierge turn
    # -------------------------------------------------------------------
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

    return {
        "turn_id": concierge_turn_id,
        "final_message": final_message,
        "visual_payload": visual_payload,
        "pending_confirmations": pending_confirmations,
        "extracted_intents": extracted_intents,
        "active_sub_agents": active_sub_agents,
        "provider_used": provider_used,
        "latency_ms": total_latency_ms,
    }
