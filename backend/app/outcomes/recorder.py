"""Outcome recorder — captures measurable agent action results to the outcomes table.

Design doc §C.1. Called from capture points in registry, dispatch, and synthesizer.

Public API:
    record_outcome(*, customer_id, session_id, turn_id, agent, intent, action,
                   outcome_type, outcome_value, meta) -> None
"""

from __future__ import annotations

import asyncio
import structlog

from app.db.models import Outcome
from app.db.session import AsyncSessionLocal
import app.audit.logger as audit_logger

_log = structlog.get_logger(__name__)

# Valid outcome type literals
OUTCOME_TYPES = frozenset({
    "conversion",
    "nps",
    "satisfaction",
    "resolved",
    "gated_confirmed",
    "gated_cancelled",
})


async def record_outcome(
    *,
    customer_id: str | None,
    session_id: str | None,
    turn_id: str | None,
    agent: str,
    intent: str,
    action: str,
    outcome_type: str,
    outcome_value: float | None = None,
    meta: dict | None = None,
) -> None:
    """Write one outcome row to the outcomes table.

    Fire-and-forget safe — the caller does not need to await the result to
    proceed; use record_outcome_nowait for that pattern.

    Args:
        customer_id: Customer PK (may be None for anonymous sessions).
        session_id:  UUID string of the session, or None.
        turn_id:     UUID string of the turn, or None.
        agent:       Sub-agent name (e.g. "sales", "roadside").
        intent:      Intent name that triggered this agent (e.g. "reserve_vehicle").
        action:      The concrete action taken (e.g. "reserve_vehicle", "dispatch_rsa").
        outcome_type: One of: conversion|nps|satisfaction|resolved|gated_confirmed|gated_cancelled.
        outcome_value: Numeric outcome (0.0/1.0 for resolved/conversion; 0-10 for NPS).
        meta:        Free-form JSONB bag for extra context (dispatch_id, model_id, etc.)
    """
    if outcome_type not in OUTCOME_TYPES:
        _log.warning(
            "outcome.unknown_type",
            outcome_type=outcome_type,
            agent=agent,
            action=action,
        )
        # Still record — don't drop data
    try:
        async with AsyncSessionLocal() as db:
            row = Outcome(
                customer_id=customer_id,
                session_id=session_id,
                turn_id=turn_id,
                agent=agent,
                intent=intent,
                action=action,
                outcome_type=outcome_type,
                outcome_value=outcome_value,
                meta=meta or {},
            )
            db.add(row)
            await db.commit()
            _log.info(
                "outcome.recorded",
                agent=agent,
                intent=intent,
                action=action,
                outcome_type=outcome_type,
                outcome_value=outcome_value,
            )
            # Emit live SSE event for The Loop visualization (G.3)
            audit_logger.fire_and_forget(
                "outcome.captured",
                session_id=session_id,
                turn_id=turn_id,
                agent=agent,
                payload={
                    "outcome_type": outcome_type,
                    "outcome_value": outcome_value,
                    "intent": intent,
                    "action": action,
                },
            )
    except Exception as exc:
        # Never crash the calling code — outcome recording is best-effort
        _log.error(
            "outcome.record_failed",
            error=str(exc),
            agent=agent,
            outcome_type=outcome_type,
        )


def record_outcome_nowait(
    *,
    customer_id: str | None,
    session_id: str | None,
    turn_id: str | None,
    agent: str,
    intent: str,
    action: str,
    outcome_type: str,
    outcome_value: float | None = None,
    meta: dict | None = None,
) -> None:
    """Schedule record_outcome as a fire-and-forget asyncio task.

    Use this from sync contexts or when you don't need to await completion.
    Requires an active event loop (i.e. inside an async request handler).
    """
    asyncio.create_task(
        record_outcome(
            customer_id=customer_id,
            session_id=session_id,
            turn_id=turn_id,
            agent=agent,
            intent=intent,
            action=action,
            outcome_type=outcome_type,
            outcome_value=outcome_value,
            meta=meta,
        )
    )
