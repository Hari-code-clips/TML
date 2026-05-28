"""Audit logger — writes every state transition to audit_events and structured logs."""

import asyncio
from typing import Any

import structlog

from app.db.models import AuditEvent
from app.db.session import AsyncSessionLocal

_logger = structlog.get_logger(__name__)


async def log(  # noqa: A001
    event_type: str,
    *,
    session_id: str | None = None,
    turn_id: str | None = None,
    agent: str | None = None,
    tool: str | None = None,
    reversibility: str | None = None,
    payload: dict[str, Any] | None = None,
    customer_id_hash: str | None = None,
    latency_ms: int | None = None,
) -> None:
    """Write one audit row and a structured log line; uses an isolated session."""
    _logger.info(
        "audit",
        event_type=event_type,
        session_id=session_id,
        turn_id=turn_id,
        agent=agent,
        tool=tool,
        reversibility=reversibility,
        latency_ms=latency_ms,
    )
    async with AsyncSessionLocal() as session:
        event = AuditEvent(
            event_type=event_type,
            session_id=session_id,
            turn_id=turn_id,
            agent=agent,
            tool=tool,
            reversibility=reversibility,
            payload=payload,
            customer_id_hash=customer_id_hash,
            latency_ms=latency_ms,
        )
        session.add(event)
        await session.commit()


def fire_and_forget(event_type: str, **kwargs: Any) -> None:
    """Schedule audit.log as a background task without awaiting it."""
    asyncio.create_task(log(event_type, **kwargs))
