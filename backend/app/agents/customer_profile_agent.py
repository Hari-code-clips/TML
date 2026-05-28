"""Customer Profile Agent — the brain of the closed loop.

Design doc §C.3. Not a conversational agent. Runs as a background asyncio task
that LISTENs on the Postgres 'agent_events' NOTIFY channel and updates
customer_profiles in response to significant audit events.

Event → Profile action mapping:
  subagent.complete for 'sales'  → if recommended_models in payload, update memory
  subagent.complete for 'finance' → if budget_inr in payload, update financial_profile
  gated.confirmed for 'reserve_vehicle' → lifecycle_stage: prospect → buyer
  gated.confirmed for 'book_service_slot' → last_active_at = now
  gated.confirmed for 'dispatch_rsa' → append life_event crisis_handled

Lifecycle:
  On FastAPI startup, an asyncio.Task is created that connects to Postgres via
  asyncpg (raw connection, not SQLAlchemy, because LISTEN requires a persistent
  connection that SQLAlchemy async sessions don't support).

  The task runs forever, reconnecting on failure. On FastAPI shutdown, the task
  is cancelled.
"""

from __future__ import annotations

import asyncio
import json
from datetime import datetime, timezone

import structlog

_log = structlog.get_logger(__name__)

# The asyncio task handle — stored so it can be cancelled on shutdown
_profile_agent_task: asyncio.Task | None = None


async def _handle_event(event: dict) -> None:
    """Process one audit event and update the customer profile accordingly."""
    event_type = event.get("event_type", "")
    agent = event.get("agent", "")
    tool = event.get("tool", "")
    session_id = event.get("session_id")
    payload = event.get("payload") or {}

    # We need to resolve customer_id from the session.
    # The audit event doesn't carry it directly, so we look it up.
    customer_id: str | None = None

    if session_id:
        try:
            from sqlalchemy import select
            from app.db.models import Session
            from app.db.session import AsyncSessionLocal
            async with AsyncSessionLocal() as db:
                row = await db.scalar(
                    select(Session.customer_id).where(Session.id == session_id)
                )
                customer_id = row
        except Exception:
            pass  # Best-effort

    if not customer_id:
        # No customer to update
        return

    try:
        from app.profile import store as profile_store

        # --- sales subagent.complete → update memory with recommended models ---
        if event_type == "subagent.complete" and agent == "sales":
            recommended = payload.get("recommended_models", [])
            if recommended:
                await profile_store.get_or_create(customer_id)
                model_ids = [
                    m.get("model_id") for m in recommended if m.get("model_id")
                ]
                if model_ids:
                    from sqlalchemy import text, update
                    from app.db.models import CustomerProfile
                    from app.db.session import AsyncSessionLocal
                    async with AsyncSessionLocal() as db:
                        await db.execute(
                            text(
                                """
                                UPDATE customer_profiles
                                SET memory = COALESCE(memory, '[]'::jsonb) ||
                                    jsonb_build_array(jsonb_build_object(
                                        'type', 'recommended_models',
                                        'models', :models::jsonb,
                                        'ts', :ts
                                    )),
                                    updated_at = NOW()
                                WHERE customer_id = :cid
                                """
                            ),
                            {
                                "cid": customer_id,
                                "models": json.dumps(model_ids),
                                "ts": datetime.now(timezone.utc).isoformat(),
                            },
                        )
                        await db.commit()
                    _log.info(
                        "profile_agent.memory_updated",
                        customer_id=customer_id,
                        models=model_ids,
                    )

        # --- finance subagent.complete → record budget signal ---
        elif event_type == "subagent.complete" and agent == "finance":
            budget = payload.get("budget_inr")
            if budget:
                await profile_store.get_or_create(customer_id)
                from sqlalchemy import text
                from app.db.session import AsyncSessionLocal
                async with AsyncSessionLocal() as db:
                    await db.execute(
                        text(
                            """
                            UPDATE customer_profiles
                            SET financial_profile = COALESCE(financial_profile, '{}'::jsonb) ||
                                jsonb_build_object('budget_inr', :budget::jsonb),
                                updated_at = NOW()
                            WHERE customer_id = :cid
                            """
                        ),
                        {"cid": customer_id, "budget": json.dumps(budget)},
                    )
                    await db.commit()
                _log.info(
                    "profile_agent.budget_recorded",
                    customer_id=customer_id,
                    budget_inr=budget,
                )

        # --- gated.confirmed for reserve_vehicle → promote to buyer ---
        elif event_type == "gated.confirmed" and tool == "reserve_vehicle":
            await profile_store.get_or_create(customer_id)
            await profile_store.update_lifecycle_stage(customer_id, "buyer")
            _log.info(
                "profile_agent.lifecycle_promoted",
                customer_id=customer_id,
                stage="buyer",
                reason="reserve_vehicle_confirmed",
            )

        # --- gated.confirmed for book_service_slot → update last_active_at ---
        elif event_type == "gated.confirmed" and tool == "book_service_slot":
            await profile_store.get_or_create(customer_id)
            from sqlalchemy import text
            from app.db.session import AsyncSessionLocal
            async with AsyncSessionLocal() as db:
                await db.execute(
                    text(
                        """
                        UPDATE customer_profiles
                        SET last_active_at = NOW(), updated_at = NOW()
                        WHERE customer_id = :cid
                        """
                    ),
                    {"cid": customer_id},
                )
                await db.commit()
            _log.info(
                "profile_agent.last_active_updated",
                customer_id=customer_id,
                reason="book_service_slot_confirmed",
            )

        # --- gated.confirmed for dispatch_rsa → log crisis_handled life event ---
        elif event_type == "gated.confirmed" and tool == "dispatch_rsa":
            await profile_store.get_or_create(customer_id)
            dispatch_id = (payload.get("args") or {}).get("dispatch_id") or payload.get("dispatch_id")
            await profile_store.append_life_event(
                customer_id,
                {
                    "type": "crisis_handled",
                    "date": datetime.now(timezone.utc).isoformat(),
                    "details": {
                        "tool": "dispatch_rsa",
                        "dispatch_id": dispatch_id,
                        "session_id": session_id,
                    },
                },
            )
            _log.info(
                "profile_agent.life_event_appended",
                customer_id=customer_id,
                event_type="crisis_handled",
            )

    except Exception as exc:
        _log.error(
            "profile_agent.handle_event_error",
            event_type=event_type,
            agent=agent,
            tool=tool,
            customer_id=customer_id,
            error=str(exc),
        )


async def _listen_loop(dsn: str) -> None:
    """Inner loop: connect to Postgres, LISTEN, process events forever."""
    import asyncpg  # type: ignore[import]

    _log.info("profile_agent.connecting")
    conn: asyncpg.Connection = await asyncpg.connect(dsn)
    _log.info("profile_agent.connected")

    async def on_notify(connection, pid, channel, payload_str):
        try:
            event = json.loads(payload_str)
        except (json.JSONDecodeError, TypeError):
            return
        asyncio.create_task(_handle_event(event))

    await conn.add_listener("agent_events", on_notify)
    _log.info("profile_agent.listening", channel="agent_events")

    try:
        # Keep connection alive forever (asyncpg will call on_notify as NOTIFY arrives)
        while True:
            await asyncio.sleep(30)
            # Send keepalive
            await conn.execute("SELECT 1")
    finally:
        await conn.remove_listener("agent_events", on_notify)
        await conn.close()


async def run_profile_agent() -> None:
    """Outer loop: runs _listen_loop with reconnect on failure.

    This is the coroutine launched as an asyncio.Task on FastAPI startup.
    It runs until cancelled.
    """
    from app.config import settings

    # Convert asyncpg DSN from SQLAlchemy URL (strip '+asyncpg' suffix)
    asyncpg_dsn = settings.database_url.replace("postgresql+asyncpg://", "postgresql://")

    backoff = 2
    while True:
        try:
            await _listen_loop(asyncpg_dsn)
        except asyncio.CancelledError:
            _log.info("profile_agent.cancelled")
            raise
        except Exception as exc:
            _log.error(
                "profile_agent.connection_failed",
                error=str(exc),
                reconnect_in_seconds=backoff,
            )
            await asyncio.sleep(backoff)
            backoff = min(backoff * 2, 60)  # exponential backoff, cap at 60s
        else:
            # _listen_loop returned normally (shouldn't happen) — reconnect
            backoff = 2


def start_profile_agent() -> asyncio.Task:
    """Create and return the background task for the Customer Profile Agent.

    Call this during FastAPI lifespan startup. Store the returned task so
    it can be cancelled during shutdown.
    """
    global _profile_agent_task
    _profile_agent_task = asyncio.create_task(
        run_profile_agent(),
        name="customer_profile_agent",
    )
    return _profile_agent_task


def stop_profile_agent() -> None:
    """Cancel the Customer Profile Agent background task."""
    global _profile_agent_task
    if _profile_agent_task and not _profile_agent_task.done():
        _profile_agent_task.cancel()
        _profile_agent_task = None
