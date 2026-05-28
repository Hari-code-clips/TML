"""Audit logger — writes every state transition to audit_events and structured logs.

Phase C addition: after writing the audit row, emits a Postgres NOTIFY on the
'agent_events' channel with the event payload as JSON. This powers:
  - Customer Profile Agent (LISTEN/NOTIFY subscriber)
  - Admin live feed (SSE endpoint re-uses NOTIFY)

Phase F addition: each audit row computes a SHA-256 hash chain:
  event_hash = sha256(prev_hash || event_type || agent || tool || created_at || payload_canonical)
  prev_hash  = event_hash of the previous row (all-zeros for first row)
This lets the jury call GET /api/admin/audit/verify to prove tamper-resistance.
"""

import asyncio
import hashlib
import json
from datetime import timezone
from typing import Any

import structlog
from sqlalchemy import select, desc

from app.db.models import AuditEvent
from app.db.session import AsyncSessionLocal

_logger = structlog.get_logger(__name__)

# Set to False in tests that don't have Postgres available
_NOTIFY_ENABLED = True

_GENESIS_HASH = "0" * 64  # All-zeros for the first event


def disable_notify() -> None:
    """Disable Postgres NOTIFY (for tests that don't have a real DB)."""
    global _NOTIFY_ENABLED
    _NOTIFY_ENABLED = False


def enable_notify() -> None:
    """Re-enable Postgres NOTIFY."""
    global _NOTIFY_ENABLED
    _NOTIFY_ENABLED = True


def _compute_event_hash(
    prev_hash: str,
    event_type: str,
    agent: str | None,
    tool: str | None,
    created_at_iso: str,
    payload: dict | None,
) -> str:
    """SHA-256 of (prev_hash || event_type || agent || tool || created_at || payload_canonical)."""
    payload_canonical = json.dumps(payload or {}, sort_keys=True, ensure_ascii=False)
    raw = "|".join([
        prev_hash,
        event_type or "",
        agent or "",
        tool or "",
        created_at_iso,
        payload_canonical,
    ])
    return hashlib.sha256(raw.encode()).hexdigest()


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
    """Write one audit row and a structured log line; uses an isolated session.

    Also emits a Postgres NOTIFY on 'agent_events' so the Customer Profile Agent
    and admin SSE feed can react in real time.

    Computes and stores a SHA-256 hash chain for tamper detection (Phase F).
    """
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
        # Fetch the most recent event_hash to build the chain
        last_result = await session.execute(
            select(AuditEvent.event_hash)
            .order_by(desc(AuditEvent.id))
            .limit(1)
        )
        last_row = last_result.scalar_one_or_none()
        prev_hash: str = last_row if last_row else _GENESIS_HASH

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
        # Flush to populate server defaults (id, created_at) before computing hash
        await session.flush()
        await session.refresh(event)

        created_at_iso = event.created_at.astimezone(timezone.utc).isoformat() if event.created_at else ""
        event_hash = _compute_event_hash(
            prev_hash=prev_hash,
            event_type=event_type,
            agent=agent,
            tool=tool,
            created_at_iso=created_at_iso,
            payload=payload,
        )
        event.prev_hash = prev_hash
        event.event_hash = event_hash

        await session.commit()

        # Emit Postgres NOTIFY on agent_events channel for real-time subscribers
        if _NOTIFY_ENABLED:
            try:
                notify_payload = json.dumps(
                    {
                        "event_type": event_type,
                        "session_id": session_id,
                        "turn_id": turn_id,
                        "agent": agent,
                        "tool": tool,
                        "reversibility": reversibility,
                        "latency_ms": latency_ms,
                        "payload": payload,
                    },
                    default=str,
                )
                # Postgres NOTIFY payload is limited to 8000 bytes; truncate safely
                if len(notify_payload) > 7900:
                    notify_payload = json.dumps(
                        {
                            "event_type": event_type,
                            "session_id": session_id,
                            "agent": agent,
                            "tool": tool,
                        },
                        default=str,
                    )
                conn = await session.connection()
                await conn.execute(
                    # Raw NOTIFY via asyncpg driver
                    __import__("sqlalchemy").text(
                        "SELECT pg_notify('agent_events', :payload)"
                    ),
                    {"payload": notify_payload},
                )
                await session.commit()
            except Exception as exc:
                # NOTIFY failure must never crash audit writing
                _logger.debug("audit.notify_failed", error=str(exc))


def fire_and_forget(event_type: str, **kwargs: Any) -> None:
    """Schedule audit.log as a background task without awaiting it."""
    asyncio.create_task(log(event_type, **kwargs))
