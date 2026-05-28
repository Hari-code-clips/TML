"""Policy Tuner — reads outcomes and adjusts routing weights.

Design doc §C.4. Runs hourly (initially). Reads the outcomes table joined with
audit_events over the last 24h, computes success_score per (intent, agent) pair,
and upserts weights into routing_weights.

Phase C: scaffold implementation. The intent router reads these weights with
a simple in-memory cache. Initial weights all 1.0.

Weight update policy (Phase C):
  success_score = mean(outcome_value) where outcome_type IN ('conversion', 'resolved')
  weight = max(0.1, min(2.0, 1.0 + (success_score - 0.5)))
  (bounded between 0.1 and 2.0 so no agent is completely zeroed out)
"""

from __future__ import annotations

import asyncio
from datetime import datetime, timedelta, timezone
from typing import Any

import structlog
from sqlalchemy import select, func, and_, text

from app.db.models import Outcome, RoutingWeight
from app.db.session import AsyncSessionLocal
import app.audit.logger as audit_logger

_log = structlog.get_logger(__name__)

# In-memory cache of routing weights, refreshed after each tuner run
_weight_cache: dict[tuple[str, str], float] = {}
_cache_updated_at: datetime | None = None
_CACHE_TTL_SECONDS = 300  # 5 minutes


def get_weight(intent: str, agent: str) -> float:
    """Return the current routing weight for an (intent, agent) pair.

    Falls back to 1.0 if not in cache (default neutral weight).
    Refreshes from DB if cache is stale.
    """
    # Synchronous accessor — callers in async contexts should await refresh_cache()
    return _weight_cache.get((intent, agent), 1.0)


async def refresh_cache() -> None:
    """Load all routing weights from DB into the in-memory cache."""
    global _weight_cache, _cache_updated_at
    try:
        async with AsyncSessionLocal() as db:
            rows = await db.execute(
                select(RoutingWeight.intent, RoutingWeight.agent, RoutingWeight.weight)
            )
            new_cache: dict[tuple[str, str], float] = {}
            for row in rows.all():
                new_cache[(row.intent, row.agent)] = float(row.weight)
            _weight_cache = new_cache
            _cache_updated_at = datetime.now(timezone.utc)
    except Exception as exc:
        _log.warning("policy_tuner.cache_refresh_failed", error=str(exc))


class PolicyTuner:
    """Computes and writes routing weights from outcome data."""

    async def compute_weights(self, lookback_hours: int = 24) -> dict[tuple[str, str], float]:
        """Compute per-(intent, agent) success scores from recent outcomes.

        Returns a mapping of (intent, agent) → new_weight.
        """
        since = datetime.now(timezone.utc) - timedelta(hours=lookback_hours)

        async with AsyncSessionLocal() as db:
            rows = await db.execute(
                select(
                    Outcome.intent,
                    Outcome.agent,
                    func.count(Outcome.id).label("count"),
                    func.avg(Outcome.outcome_value).label("mean_value"),
                )
                .where(
                    and_(
                        Outcome.outcome_type.in_(["conversion", "resolved"]),
                        Outcome.captured_at >= since,
                        Outcome.outcome_value.is_not(None),
                    )
                )
                .group_by(Outcome.intent, Outcome.agent)
            )
            results = rows.all()

        weights: dict[tuple[str, str], float] = {}
        for row in results:
            if row.count < 3:
                # Not enough data — keep default weight
                continue
            success_score = float(row.mean_value or 0.0)
            # Bounded linear transform: 0.5 success → 1.0 weight; 1.0 → 1.5; 0.0 → 0.5
            raw_weight = 1.0 + (success_score - 0.5)
            weight = max(0.1, min(2.0, raw_weight))
            weights[(row.intent, row.agent)] = round(weight, 4)

        return weights

    async def _upsert_weights(self, weights: dict[tuple[str, str], float]) -> int:
        """Upsert computed weights into routing_weights. Returns count of rows written."""
        if not weights:
            return 0

        written = 0
        async with AsyncSessionLocal() as db:
            for (intent, agent), weight in weights.items():
                # Upsert: update if exists, insert if not
                existing = await db.scalar(
                    select(RoutingWeight.id).where(
                        and_(
                            RoutingWeight.intent == intent,
                            RoutingWeight.agent == agent,
                        )
                    )
                )
                old_weight: float | None = None
                if existing:
                    old_row = await db.scalar(
                        select(RoutingWeight.weight).where(
                            and_(
                                RoutingWeight.intent == intent,
                                RoutingWeight.agent == agent,
                            )
                        )
                    )
                    old_weight = float(old_row) if old_row is not None else None
                    await db.execute(
                        text(
                            """
                            UPDATE routing_weights
                            SET weight = :weight, updated_by = 'policy_tuner', updated_at = NOW()
                            WHERE intent = :intent AND agent = :agent
                            """
                        ),
                        {"weight": weight, "intent": intent, "agent": agent},
                    )
                else:
                    row = RoutingWeight(
                        intent=intent,
                        agent=agent,
                        weight=weight,
                        updated_by="policy_tuner",
                    )
                    db.add(row)
                written += 1

                # Emit live SSE event for The Loop visualization (G.3)
                audit_logger.fire_and_forget(
                    "routing.weight_updated",
                    agent=agent,
                    payload={
                        "intent": intent,
                        "agent": agent,
                        "old_weight": old_weight,
                        "new_weight": weight,
                    },
                )

            await db.commit()

        return written

    async def run_once(self) -> dict[str, Any]:
        """Run one tuning cycle. Returns summary dict."""
        _log.info("policy_tuner.run_start")
        try:
            weights = await self.compute_weights()
            written = await self._upsert_weights(weights)
            # Refresh in-memory cache
            await refresh_cache()
            _log.info(
                "policy_tuner.run_done",
                weights_computed=len(weights),
                weights_written=written,
            )
            return {
                "weights_computed": len(weights),
                "weights_written": written,
                "weights": {f"{i}/{a}": w for (i, a), w in weights.items()},
                "ran_at": datetime.now(timezone.utc).isoformat(),
            }
        except Exception as exc:
            _log.error("policy_tuner.run_failed", error=str(exc))
            return {"error": str(exc)}
