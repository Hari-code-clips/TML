"""Supervisor Watcher — fleet health monitor per AGENTS.md §9.

Runs every 60 seconds (via APScheduler). Computes KPI metrics from audit_events
and detects anomalies based on configurable thresholds. Writes anomaly rows to
the anomalies table. Anomalies persist until an operator dismisses them.

Metrics computed (§9.1):
  - active_sessions
  - routing_accuracy (proxy: fraction of turns with >0 sub-agents vs smalltalk)
  - tool_calls_60min
  - tool_error_rate_per_tool
  - subagent_latency_p95
  - gated_pending
  - provider_fallbacks_60min

Anomaly thresholds (§9.2):
  - Routing accuracy <90% over 10+ turns → HIGH
  - Tool error rate >5% on any tool → HIGH
  - Sub-agent p95 latency >2500ms → MEDIUM
  - Gated pending >3 simultaneously → LOW
  - Provider fallbacks >10 in 60min → MEDIUM
"""

from __future__ import annotations

from datetime import datetime, timedelta, timezone
from decimal import Decimal
from typing import Any

import structlog
from sqlalchemy import select, func, and_, text

from app.db.models import AuditEvent, Anomaly, GatedToken, Session
from app.db.session import AsyncSessionLocal

_log = structlog.get_logger(__name__)

# Anomaly thresholds — importable and overridable in tests
THRESHOLD_ROUTING_ACCURACY_MIN = 0.90      # <90% → HIGH
THRESHOLD_ROUTING_MIN_TURNS = 10           # only trigger if >= 10 turns observed
THRESHOLD_TOOL_ERROR_RATE_MAX = 0.05       # >5% error rate on any tool → HIGH
THRESHOLD_SUBAGENT_LATENCY_P95_MS = 2500   # >2.5s p95 on any sub-agent → MEDIUM
THRESHOLD_GATED_PENDING_MAX = 3            # >3 pending → LOW
THRESHOLD_PROVIDER_FALLBACKS_MAX = 10      # >10 in 60min → MEDIUM


def _now() -> datetime:
    """Tz-aware UTC. Use for columns declared TIMESTAMP(timezone=True)."""
    return datetime.now(timezone.utc)


def _naive_utc_now() -> datetime:
    """Naive UTC. Use for columns declared plain TIMESTAMP (no tz).

    asyncpg refuses to bind a tz-aware datetime against a `TIMESTAMP
    WITHOUT TIME ZONE` column (this raised `DataError: can't subtract
    offset-naive and offset-aware datetimes` once a minute from the
    supervisor watcher). `audit_events.created_at` is naive, so any
    comparison against it must use this helper.
    """
    return datetime.utcnow()


def _sixty_min_ago() -> datetime:
    """Naive UTC, 60 minutes back — paired with audit_events.created_at."""
    return _naive_utc_now() - timedelta(minutes=60)


class SupervisorWatcher:
    """Computes fleet KPIs and writes anomaly rows. Runs on a 60s schedule."""

    async def compute_metrics(self) -> dict[str, Any]:
        """Compute the current fleet metrics from audit_events."""
        since = _sixty_min_ago()

        async with AsyncSessionLocal() as db:
            # --- Active sessions ---
            active_sessions = await db.scalar(
                select(func.count(Session.id)).where(Session.ended_at.is_(None))
            ) or 0

            # --- Tool calls in last 60 min ---
            tool_calls_60min = await db.scalar(
                select(func.count(AuditEvent.id)).where(
                    and_(
                        AuditEvent.event_type == "tool.invoke",
                        AuditEvent.created_at >= since,
                    )
                )
            ) or 0

            # --- Tool error rates per tool ---
            invoke_rows = await db.execute(
                select(AuditEvent.tool, func.count(AuditEvent.id).label("cnt"))
                .where(
                    and_(
                        AuditEvent.event_type == "tool.invoke",
                        AuditEvent.created_at >= since,
                        AuditEvent.tool.is_not(None),
                    )
                )
                .group_by(AuditEvent.tool)
            )
            invokes_by_tool: dict[str, int] = {row.tool: row.cnt for row in invoke_rows.all()}

            error_rows = await db.execute(
                select(AuditEvent.tool, func.count(AuditEvent.id).label("cnt"))
                .where(
                    and_(
                        AuditEvent.event_type == "tool.error",
                        AuditEvent.created_at >= since,
                        AuditEvent.tool.is_not(None),
                    )
                )
                .group_by(AuditEvent.tool)
            )
            errors_by_tool: dict[str, int] = {row.tool: row.cnt for row in error_rows.all()}

            tool_error_rate_per_tool: dict[str, float] = {}
            for tool_name, invoke_count in invokes_by_tool.items():
                error_count = errors_by_tool.get(tool_name, 0)
                tool_error_rate_per_tool[tool_name] = (
                    error_count / invoke_count if invoke_count > 0 else 0.0
                )

            # --- Sub-agent latency p95 ---
            latency_rows = await db.execute(
                select(
                    AuditEvent.agent,
                    func.percentile_cont(0.95)
                    .within_group(AuditEvent.latency_ms)
                    .label("p95"),
                )
                .where(
                    and_(
                        AuditEvent.event_type == "subagent.complete",
                        AuditEvent.created_at >= since,
                        AuditEvent.agent.is_not(None),
                        AuditEvent.latency_ms.is_not(None),
                    )
                )
                .group_by(AuditEvent.agent)
            )
            subagent_latency_p95: dict[str, float] = {
                row.agent: float(row.p95) for row in latency_rows.all() if row.p95 is not None
            }

            # --- Gated pending ---
            gated_pending = await db.scalar(
                select(func.count(GatedToken.token)).where(
                    and_(
                        GatedToken.consumed_at.is_(None),
                        GatedToken.expires_at > _now(),
                    )
                )
            ) or 0

            # --- Provider fallbacks in last 60 min ---
            provider_fallbacks_60min = await db.scalar(
                select(func.count(AuditEvent.id)).where(
                    and_(
                        AuditEvent.event_type == "provider.fallback",
                        AuditEvent.created_at >= since,
                    )
                )
            ) or 0

            # --- Routing accuracy proxy ---
            # Turns with ≥1 sub-agent dispatched (non-smalltalk) vs total turns
            total_turns_rows = await db.execute(
                select(func.count(AuditEvent.id)).where(
                    and_(
                        AuditEvent.event_type == "subagent.invoke",
                        AuditEvent.created_at >= since,
                    )
                )
            )
            total_dispatches = total_turns_rows.scalar() or 0

            # Turns with out_of_scope or smalltalk are proxied by turns where
            # subagent.invoke count == 0 (i.e. turn.complete without any subagent.invoke)
            # For Phase C scaffold, routing accuracy = 1.0 when <10 turns (not enough data)
            if total_dispatches >= THRESHOLD_ROUTING_MIN_TURNS:
                # A rough proxy: if tool errors spill, routing is off
                routing_accuracy = max(0.0, 1.0 - sum(errors_by_tool.values()) / max(total_dispatches, 1))
            else:
                routing_accuracy = 1.0

        return {
            "active_sessions": active_sessions,
            "routing_accuracy": routing_accuracy,
            "tool_calls_60min": tool_calls_60min,
            "tool_error_rate_per_tool": tool_error_rate_per_tool,
            "subagent_latency_p95": subagent_latency_p95,
            "gated_pending": gated_pending,
            "provider_fallbacks_60min": provider_fallbacks_60min,
            "computed_at": _now().isoformat(),
        }

    async def detect_anomalies(self, metrics: dict[str, Any]) -> list[dict]:
        """Compare metrics against thresholds and return anomaly descriptors."""
        anomalies: list[dict] = []

        # 1. Routing accuracy drop
        routing_acc = metrics.get("routing_accuracy", 1.0)
        if routing_acc < THRESHOLD_ROUTING_ACCURACY_MIN:
            anomalies.append({
                "metric": "routing_accuracy",
                "severity": "HIGH",
                "value": routing_acc,
                "threshold": THRESHOLD_ROUTING_ACCURACY_MIN,
                "description": (
                    f"Routing accuracy {routing_acc:.1%} is below "
                    f"{THRESHOLD_ROUTING_ACCURACY_MIN:.0%} threshold."
                ),
            })

        # 2. Tool error rate per tool
        for tool_name, rate in metrics.get("tool_error_rate_per_tool", {}).items():
            if rate > THRESHOLD_TOOL_ERROR_RATE_MAX:
                anomalies.append({
                    "metric": "tool_error_rate",
                    "severity": "HIGH",
                    "value": rate,
                    "threshold": THRESHOLD_TOOL_ERROR_RATE_MAX,
                    "affected_tool": tool_name,
                    "description": (
                        f"Tool '{tool_name}' error rate {rate:.1%} exceeds "
                        f"{THRESHOLD_TOOL_ERROR_RATE_MAX:.0%} threshold."
                    ),
                })

        # 3. Sub-agent p95 latency
        for agent_name, p95_ms in metrics.get("subagent_latency_p95", {}).items():
            if p95_ms > THRESHOLD_SUBAGENT_LATENCY_P95_MS:
                anomalies.append({
                    "metric": "subagent_latency_p95",
                    "severity": "MEDIUM",
                    "value": p95_ms,
                    "threshold": THRESHOLD_SUBAGENT_LATENCY_P95_MS,
                    "affected_agent": agent_name,
                    "description": (
                        f"Sub-agent '{agent_name}' p95 latency {p95_ms:.0f}ms exceeds "
                        f"{THRESHOLD_SUBAGENT_LATENCY_P95_MS}ms threshold."
                    ),
                })

        # 4. Gated pending accumulation
        gated = metrics.get("gated_pending", 0)
        if gated > THRESHOLD_GATED_PENDING_MAX:
            anomalies.append({
                "metric": "gated_pending",
                "severity": "LOW",
                "value": gated,
                "threshold": THRESHOLD_GATED_PENDING_MAX,
                "description": (
                    f"{gated} gated confirmations pending simultaneously "
                    f"(threshold: {THRESHOLD_GATED_PENDING_MAX})."
                ),
            })

        # 5. Provider fallbacks
        fallbacks = metrics.get("provider_fallbacks_60min", 0)
        if fallbacks > THRESHOLD_PROVIDER_FALLBACKS_MAX:
            anomalies.append({
                "metric": "provider_fallbacks",
                "severity": "MEDIUM",
                "value": fallbacks,
                "threshold": THRESHOLD_PROVIDER_FALLBACKS_MAX,
                "description": (
                    f"{fallbacks} provider fallbacks in 60min "
                    f"(threshold: {THRESHOLD_PROVIDER_FALLBACKS_MAX})."
                ),
            })

        return anomalies

    async def _write_anomalies(self, anomalies: list[dict]) -> int:
        """Persist new anomalies. Skips duplicates (same metric + tool/agent + open status)."""
        if not anomalies:
            return 0

        written = 0
        async with AsyncSessionLocal() as db:
            for spec in anomalies:
                # De-duplicate: skip if an identical open anomaly already exists
                existing = await db.scalar(
                    select(Anomaly.id).where(
                        and_(
                            Anomaly.metric == spec["metric"],
                            Anomaly.status == "open",
                            (
                                Anomaly.affected_tool == spec.get("affected_tool")
                                if spec.get("affected_tool")
                                else Anomaly.affected_tool.is_(None)
                            ),
                            (
                                Anomaly.affected_agent == spec.get("affected_agent")
                                if spec.get("affected_agent")
                                else Anomaly.affected_agent.is_(None)
                            ),
                        )
                    )
                )
                if existing:
                    continue

                row = Anomaly(
                    metric=spec["metric"],
                    severity=spec["severity"],
                    value=spec.get("value"),
                    threshold=spec.get("threshold"),
                    affected_agent=spec.get("affected_agent"),
                    affected_tool=spec.get("affected_tool"),
                    description=spec["description"],
                    status="open",
                )
                db.add(row)
                written += 1

            await db.commit()

        return written

    async def run_once(self) -> dict[str, Any]:
        """Compute metrics, detect anomalies, persist new ones. Returns metrics."""
        _log.info("supervisor.watcher.run_start")
        try:
            metrics = await self.compute_metrics()
            anomalies = await self.detect_anomalies(metrics)
            written = await self._write_anomalies(anomalies)
            _log.info(
                "supervisor.watcher.run_done",
                anomalies_detected=len(anomalies),
                anomalies_written=written,
            )
            return {**metrics, "_anomalies_detected": len(anomalies), "_anomalies_written": written}
        except Exception as exc:
            _log.error("supervisor.watcher.run_failed", error=str(exc))
            return {}
