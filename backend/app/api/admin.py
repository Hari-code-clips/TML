"""Admin API — KPIs, audit log, live SSE feed, anomalies, outcomes, proactive triggers.

All endpoints gated by a placeholder admin check:
  Query param ?admin=true OR header X-Admin: true

Real auth wiring is a follow-up. Phase C ships the placeholder.

Routes:
  GET  /api/admin/kpi                         — 4 key KPIs
  GET  /api/admin/audit                       — paginated audit log
  GET  /api/admin/live                        — SSE stream of new audit events
  GET  /api/admin/anomalies                   — anomaly queue
  POST /api/admin/anomalies/{id}/dismiss      — dismiss an anomaly
  GET  /api/admin/outcomes/rollup             — outcome aggregates per agent
  GET  /api/admin/proactive                   — proactive trigger queue
  POST /api/admin/proactive/{id}/approve      — approve a proactive trigger
  POST /api/admin/proactive/{id}/cancel       — cancel a proactive trigger
  POST /api/admin/proactive/run/{agent_name}  — manually trigger a proactive agent
"""

from __future__ import annotations

import asyncio
import json
from datetime import datetime, timedelta, timezone
from typing import AsyncGenerator

import structlog
from fastapi import APIRouter, Depends, HTTPException, Query, Request, Response
from fastapi.responses import StreamingResponse
from sqlalchemy import select, func, and_, update, desc, text

from app.auth.dependencies import require_admin as jwt_require_admin
from app.db.models import AuditEvent, Anomaly, Outcome, ProactiveTrigger, GatedToken, Session
from app.db.session import AsyncSessionLocal

_log = structlog.get_logger(__name__)

router = APIRouter(tags=["admin"])


# ---------------------------------------------------------------------------
# Admin check — JWT-based (Phase F)
# ---------------------------------------------------------------------------

# Alias for use in Depends()
_require_admin = jwt_require_admin


# ---------------------------------------------------------------------------
# GET /api/admin/kpi
# ---------------------------------------------------------------------------


@router.get("/admin/kpi")
async def get_kpis(dep=Depends(_require_admin)) -> dict:
    """Return the current 4 KPIs for the admin dashboard."""
    try:
        from app.supervisor.watcher import SupervisorWatcher
        watcher = SupervisorWatcher()
        metrics = await watcher.compute_metrics()
        return {
            "active_conversations": metrics.get("active_sessions", 0),
            "routing_accuracy": round(metrics.get("routing_accuracy", 1.0), 4),
            "tool_calls_60min": metrics.get("tool_calls_60min", 0),
            "pending_confirmations": metrics.get("gated_pending", 0),
            "computed_at": metrics.get("computed_at"),
        }
    except Exception as exc:
        _log.error("admin.kpi_failed", error=str(exc))
        return {
            "active_conversations": 0,
            "routing_accuracy": 1.0,
            "tool_calls_60min": 0,
            "pending_confirmations": 0,
            "computed_at": datetime.now(timezone.utc).isoformat(),
        }


# ---------------------------------------------------------------------------
# GET /api/admin/audit
# ---------------------------------------------------------------------------


@router.get("/admin/audit")
async def get_audit_log(
    dep=Depends(_require_admin),
    limit: int = Query(100, ge=1, le=500),
    session_id: str | None = Query(None),
    agent: str | None = Query(None),
    event_type: str | None = Query(None),
    offset: int = Query(0, ge=0),
) -> dict:
    """Return paginated audit events."""
    async with AsyncSessionLocal() as db:
        q = select(AuditEvent).order_by(desc(AuditEvent.created_at))
        if session_id:
            q = q.where(AuditEvent.session_id == session_id)
        if agent:
            q = q.where(AuditEvent.agent == agent)
        if event_type:
            q = q.where(AuditEvent.event_type == event_type)
        q = q.offset(offset).limit(limit)

        result = await db.execute(q)
        rows = result.scalars().all()

        events = [
            {
                "id": row.id,
                "session_id": row.session_id,
                "turn_id": row.turn_id,
                "event_type": row.event_type,
                "agent": row.agent,
                "tool": row.tool,
                "reversibility": row.reversibility,
                "payload": row.payload,
                "latency_ms": row.latency_ms,
                "created_at": row.created_at.isoformat() if row.created_at else None,
            }
            for row in rows
        ]

        return {"events": events, "count": len(events), "offset": offset, "limit": limit}


# ---------------------------------------------------------------------------
# GET /api/admin/live — SSE stream of audit events
# ---------------------------------------------------------------------------


# In-memory queue for SSE subscribers (agent_events NOTIFY or polling fallback)
_sse_queues: list[asyncio.Queue] = []


def broadcast_live_event(event_dict: dict) -> None:
    """Push a live event to all connected SSE clients.

    Called by the audit logger NOTIFY handler (or polling fallback).
    """
    for q in list(_sse_queues):
        try:
            q.put_nowait(event_dict)
        except asyncio.QueueFull:
            pass


async def _audit_sse_generator(request: Request) -> AsyncGenerator[str, None]:
    """Generate SSE events from the audit event stream."""
    q: asyncio.Queue = asyncio.Queue(maxsize=50)
    _sse_queues.append(q)
    try:
        # Send a heartbeat every 15s to keep connection alive
        while True:
            if await request.is_disconnected():
                break
            try:
                event = await asyncio.wait_for(q.get(), timeout=15.0)
                yield f"data: {json.dumps(event, default=str)}\n\n"
            except asyncio.TimeoutError:
                yield "data: {\"type\": \"heartbeat\"}\n\n"
    finally:
        try:
            _sse_queues.remove(q)
        except ValueError:
            pass


@router.get("/admin/live")
async def live_audit_stream(
    request: Request,
    dep=Depends(jwt_require_admin),
) -> StreamingResponse:
    """SSE stream of new audit events as they arrive. Requires admin JWT."""
    # SSE origin check — verify the request origin is in the allowlist
    from app.config import settings as _cfg
    allowed_origins = {o.strip() for o in _cfg.cors_origins.split(",") if o.strip()}
    req_origin = request.headers.get("origin")
    if req_origin and req_origin not in allowed_origins:
        raise HTTPException(status_code=403, detail="Origin not allowed")
    return StreamingResponse(
        _audit_sse_generator(request),
        media_type="text/event-stream",
        headers={
            "Cache-Control": "no-cache",
            "X-Accel-Buffering": "no",
        },
    )


# ---------------------------------------------------------------------------
# GET /api/admin/anomalies
# ---------------------------------------------------------------------------


@router.get("/admin/anomalies")
async def get_anomalies(
    dep=Depends(_require_admin),
    status: str = Query("open"),
    limit: int = Query(50, ge=1, le=200),
) -> dict:
    """Return anomaly queue filtered by status."""
    async with AsyncSessionLocal() as db:
        q = (
            select(Anomaly)
            .where(Anomaly.status == status)
            .order_by(desc(Anomaly.detected_at))
            .limit(limit)
        )
        result = await db.execute(q)
        rows = result.scalars().all()

        anomalies = [
            {
                "id": row.id,
                "metric": row.metric,
                "severity": row.severity,
                "value": float(row.value) if row.value is not None else None,
                "threshold": float(row.threshold) if row.threshold is not None else None,
                "affected_agent": row.affected_agent,
                "affected_tool": row.affected_tool,
                "description": row.description,
                "status": row.status,
                "detected_at": row.detected_at.isoformat() if row.detected_at else None,
                "dismissed_at": row.dismissed_at.isoformat() if row.dismissed_at else None,
                "dismissed_by": row.dismissed_by,
            }
            for row in rows
        ]
        return {"anomalies": anomalies, "count": len(anomalies)}


# ---------------------------------------------------------------------------
# POST /api/admin/anomalies/{id}/dismiss
# ---------------------------------------------------------------------------


@router.post("/admin/anomalies/{anomaly_id}/dismiss")
async def dismiss_anomaly(
    anomaly_id: str,
    dep=Depends(_require_admin),
    dismissed_by: str = Query("admin"),
) -> dict:
    """Mark an anomaly as dismissed."""
    async with AsyncSessionLocal() as db:
        result = await db.execute(
            update(Anomaly)
            .where(and_(Anomaly.id == anomaly_id, Anomaly.status == "open"))
            .values(
                status="dismissed",
                dismissed_at=datetime.now(timezone.utc),
                dismissed_by=dismissed_by,
            )
            .returning(Anomaly.id)
        )
        affected = result.fetchone()
        await db.commit()
        if not affected:
            raise HTTPException(status_code=404, detail="Anomaly not found or already dismissed")
        return {"id": anomaly_id, "status": "dismissed"}


# ---------------------------------------------------------------------------
# GET /api/admin/outcomes/rollup
# ---------------------------------------------------------------------------


@router.get("/admin/outcomes/rollup")
async def get_outcomes_rollup(
    dep=Depends(_require_admin),
    days: int = Query(7, ge=1, le=90),
) -> dict:
    """Return outcome aggregates per agent per outcome_type over the last N days."""
    since = datetime.now(timezone.utc) - timedelta(days=days)
    async with AsyncSessionLocal() as db:
        rows = await db.execute(
            select(
                Outcome.agent,
                Outcome.outcome_type,
                func.count(Outcome.id).label("count"),
                func.avg(Outcome.outcome_value).label("mean_value"),
            )
            .where(Outcome.captured_at >= since)
            .group_by(Outcome.agent, Outcome.outcome_type)
            .order_by(Outcome.agent, Outcome.outcome_type)
        )
        rollup_rows = rows.all()

    # Structure as { agent: { outcome_type: { count, mean_value } } }
    rollup: dict = {}
    for row in rollup_rows:
        agent = row.agent
        otype = row.outcome_type
        if agent not in rollup:
            rollup[agent] = {}
        rollup[agent][otype] = {
            "count": row.count,
            "mean_value": round(float(row.mean_value), 4) if row.mean_value is not None else None,
        }

    return {"days": days, "since": since.isoformat(), "rollup": rollup}


# ---------------------------------------------------------------------------
# GET /api/admin/proactive
# ---------------------------------------------------------------------------


@router.get("/admin/proactive")
async def get_proactive_triggers(
    dep=Depends(_require_admin),
    status: str = Query("proposed"),
    limit: int = Query(50, ge=1, le=200),
) -> dict:
    """Return proactive trigger queue filtered by status."""
    async with AsyncSessionLocal() as db:
        q = (
            select(ProactiveTrigger)
            .where(ProactiveTrigger.status == status)
            .order_by(desc(ProactiveTrigger.created_at))
            .limit(limit)
        )
        result = await db.execute(q)
        rows = result.scalars().all()

        triggers = [
            {
                "id": row.id,
                "agent": row.agent,
                "customer_id": row.customer_id,
                "trigger_reason": row.trigger_reason,
                "proposed_action": row.proposed_action,
                "status": row.status,
                "channel": row.channel,
                "created_at": row.created_at.isoformat() if row.created_at else None,
                "actioned_at": row.actioned_at.isoformat() if row.actioned_at else None,
                "actioned_by": row.actioned_by,
            }
            for row in rows
        ]
        return {"triggers": triggers, "count": len(triggers)}


# ---------------------------------------------------------------------------
# POST /api/admin/proactive/{id}/approve
# ---------------------------------------------------------------------------


@router.post("/admin/proactive/{trigger_id}/approve")
async def approve_proactive_trigger(
    trigger_id: str,
    dep=Depends(_require_admin),
    actioned_by: str = Query("admin"),
) -> dict:
    """Approve a proactive trigger (mark as approved; actual send is follow-up)."""
    async with AsyncSessionLocal() as db:
        result = await db.execute(
            update(ProactiveTrigger)
            .where(
                and_(
                    ProactiveTrigger.id == trigger_id,
                    ProactiveTrigger.status == "proposed",
                )
            )
            .values(
                status="approved",
                actioned_at=datetime.now(timezone.utc),
                actioned_by=actioned_by,
            )
            .returning(ProactiveTrigger.id)
        )
        affected = result.fetchone()
        await db.commit()
        if not affected:
            raise HTTPException(
                status_code=404, detail="Trigger not found or already actioned"
            )
        return {"id": trigger_id, "status": "approved"}


# ---------------------------------------------------------------------------
# POST /api/admin/proactive/{id}/cancel
# ---------------------------------------------------------------------------


@router.post("/admin/proactive/{trigger_id}/cancel")
async def cancel_proactive_trigger(
    trigger_id: str,
    dep=Depends(_require_admin),
    actioned_by: str = Query("admin"),
) -> dict:
    """Cancel a proactive trigger."""
    async with AsyncSessionLocal() as db:
        result = await db.execute(
            update(ProactiveTrigger)
            .where(
                and_(
                    ProactiveTrigger.id == trigger_id,
                    ProactiveTrigger.status.in_(["proposed", "approved"]),
                )
            )
            .values(
                status="cancelled",
                actioned_at=datetime.now(timezone.utc),
                actioned_by=actioned_by,
            )
            .returning(ProactiveTrigger.id)
        )
        affected = result.fetchone()
        await db.commit()
        if not affected:
            raise HTTPException(
                status_code=404, detail="Trigger not found or already actioned"
            )
        return {"id": trigger_id, "status": "cancelled"}


# ---------------------------------------------------------------------------
# POST /api/admin/proactive/run/{agent_name} — manual trigger
# ---------------------------------------------------------------------------


@router.post("/admin/proactive/run/{agent_name}")
async def run_proactive_agent(
    agent_name: str,
    dep=Depends(_require_admin),
) -> dict:
    """Manually fire a proactive agent on demand. Returns proposed_count."""
    from app.scheduler import get_proactive_agent
    agent = get_proactive_agent(agent_name)
    if agent is None:
        raise HTTPException(
            status_code=404,
            detail=f"Proactive agent '{agent_name}' not found. "
                   f"Valid: lead_nurture, service_predictive, warranty_watch",
        )
    proposed_count = await agent.run_once()
    return {"agent": agent_name, "proposed_count": proposed_count}


# ---------------------------------------------------------------------------
# GET /api/admin/routing-weights
# ---------------------------------------------------------------------------


@router.get("/admin/routing-weights")
async def get_routing_weights(dep=Depends(_require_admin)) -> dict:
    """Return all routing weights from the policy tuner."""
    from app.db.models import RoutingWeight
    async with AsyncSessionLocal() as db:
        rows = await db.execute(
            select(
                RoutingWeight.intent,
                RoutingWeight.agent,
                RoutingWeight.weight,
                RoutingWeight.updated_by,
                RoutingWeight.updated_at,
            ).order_by(RoutingWeight.intent, RoutingWeight.agent)
        )
        weights = [
            {
                "intent": r.intent,
                "agent": r.agent,
                "weight": float(r.weight),
                "updated_by": r.updated_by,
                "updated_at": r.updated_at.isoformat() if r.updated_at else None,
            }
            for r in rows.all()
        ]
    return {"weights": weights, "count": len(weights)}


# ---------------------------------------------------------------------------
# GET /api/admin/lifecycle/{customer_id}  (spec §E.8)
# ---------------------------------------------------------------------------


@router.get("/admin/lifecycle/{customer_id}")
async def get_customer_lifecycle(
    customer_id: str,
    dep=Depends(_require_admin),
) -> dict:
    """Return a customer's lifecycle stage and recent events.

    Spec §E.8: admin endpoint for lifecycle stage inspection.
    """
    from app.db.models import CustomerProfile, AuditEvent as AE

    async with AsyncSessionLocal() as db:
        # Fetch the customer profile
        profile_row = await db.execute(
            select(
                CustomerProfile.customer_id,
                CustomerProfile.lifecycle_stage,
                CustomerProfile.loyalty_tier,
                CustomerProfile.referrals_made,
                CustomerProfile.last_active_at,
                CustomerProfile.updated_at,
            ).where(CustomerProfile.customer_id == customer_id)
        )
        profile = profile_row.fetchone()

        # Fetch recent audit events for this customer's sessions
        events_result = await db.execute(
            select(
                AE.event_type,
                AE.agent,
                AE.tool,
                AE.latency_ms,
                AE.created_at,
            )
            .join(Session, AE.session_id == Session.id, isouter=True)
            .where(Session.customer_id == customer_id)
            .order_by(desc(AE.created_at))
            .limit(20)
        )
        events = [
            {
                "event_type": r.event_type,
                "agent": r.agent,
                "tool": r.tool,
                "latency_ms": r.latency_ms,
                "created_at": r.created_at.isoformat() if r.created_at else None,
            }
            for r in events_result.all()
        ]

    if not profile:
        return {
            "customer_id": customer_id,
            "lifecycle_stage": "unknown",
            "loyalty_tier": None,
            "referrals_made": 0,
            "recent_events": events,
            "last_active_at": None,
        }

    return {
        "customer_id": customer_id,
        "lifecycle_stage": profile.lifecycle_stage,
        "loyalty_tier": profile.loyalty_tier,
        "referrals_made": profile.referrals_made or 0,
        "recent_events": events,
        "last_active_at": (
            profile.last_active_at.isoformat() if profile.last_active_at else None
        ),
    }


# ---------------------------------------------------------------------------
# GET /api/admin/audit/verify — walk the hash chain and detect tampering
# ---------------------------------------------------------------------------


@router.get("/admin/audit/verify")
async def verify_audit_chain(dep=Depends(_require_admin)) -> dict:
    """Re-walk the entire audit hash chain and report if any row was tampered.

    Returns:
        {"verified": True} when the chain is intact.
        {"verified": False, "broken_at_id": <id>} when a broken link is found.
    """
    import hashlib
    import json as _json

    from app.audit.logger import _GENESIS_HASH, _compute_event_hash

    async with AsyncSessionLocal() as db:
        result = await db.execute(
            select(AuditEvent).order_by(AuditEvent.id.asc())
        )
        rows = result.scalars().all()

    # Build an index of all known event_hashes for prev_hash anchor verification.
    known_hashes: set[str] = {_GENESIS_HASH}
    for row in rows:
        if row.event_hash:
            known_hashes.add(row.event_hash)

    # Verify each Phase-F row:
    #   a) event_hash matches the recomputed hash (tamper detection)
    #   b) prev_hash is either the genesis hash or a known event_hash (chain anchor)
    for row in rows:
        if row.event_hash is None:
            # Pre-Phase-F or un-hashed row — skip
            continue

        created_at_iso = (
            row.created_at.astimezone(__import__("datetime").timezone.utc).isoformat()
            if row.created_at
            else ""
        )
        expected_event_hash = _compute_event_hash(
            prev_hash=row.prev_hash or _GENESIS_HASH,
            event_type=row.event_type,
            agent=row.agent,
            tool=row.tool,
            created_at_iso=created_at_iso,
            payload=row.payload,
        )

        # Tamper check: event_hash must match the recomputed value
        if row.event_hash != expected_event_hash:
            return {"verified": False, "broken_at_id": row.id}

        # Anchor check: prev_hash must be the genesis or a real event_hash we know
        if row.prev_hash and row.prev_hash not in known_hashes:
            return {"verified": False, "broken_at_id": row.id}

    return {"verified": True}


# ---------------------------------------------------------------------------
# Admin demo: POST /api/admin/demo/persona — issue JWT for a demo customer
# ---------------------------------------------------------------------------


@router.post("/admin/demo/persona")
async def demo_persona_token(
    customer_id: str = Query(..., description="Customer ID to impersonate"),
    dep=Depends(_require_admin),
) -> dict:
    """Issue a short-lived access JWT for a demo persona. Admin only."""
    from app.auth.jwt_tokens import encode_access_token
    from sqlalchemy import select
    from app.db.models import Customer as CModel

    async with AsyncSessionLocal() as db:
        result = await db.execute(select(CModel).where(CModel.id == customer_id))
        customer = result.scalar_one_or_none()

    if customer is None:
        raise HTTPException(status_code=404, detail="Customer not found")

    token = encode_access_token(customer.id, customer.role)
    return {
        "customer_id": customer.id,
        "customer_name": customer.name,
        "role": customer.role,
        "access_token": token,
    }
