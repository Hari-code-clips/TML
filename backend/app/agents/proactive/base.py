"""Base class for proactive autonomous agents.

Design doc §C.2. Proactive agents scan the database on a schedule,
produce proposed actions, and write rows to proactive_triggers.
They never talk to users directly — they propose; operators approve.
"""

from __future__ import annotations

from abc import ABC, abstractmethod
from datetime import datetime, timezone

import structlog

from app.db.models import ProactiveTrigger
from app.db.session import AsyncSessionLocal

_log = structlog.get_logger(__name__)


class ProposedAction:
    """A single proposed action from a proactive agent scan.

    Attributes:
        customer_id:     Customer to whom this action applies (may be None for fleet-level).
        trigger_reason:  Human-readable explanation of why this was triggered.
        proposed_action: JSON-serializable dict describing the proposed action.
        channel:         Preferred delivery channel (whatsapp|email|sms|in_app|None).
    """

    def __init__(
        self,
        *,
        customer_id: str | None,
        trigger_reason: str,
        proposed_action: dict,
        channel: str | None = None,
    ) -> None:
        self.customer_id = customer_id
        self.trigger_reason = trigger_reason
        self.proposed_action = proposed_action
        self.channel = channel


class ProactiveAgent(ABC):
    """Abstract base for all proactive autonomous agents.

    Subclasses define:
        name (str):        Unique agent identifier (snake_case).
        cron_expr (str):   Cron expression for documentation; actual scheduling is
                           wired in app/scheduler/__init__.py via APScheduler.

    The run_once() method is the scheduler entry point — it calls scan() and
    persists every ProposedAction to proactive_triggers.
    """

    name: str
    cron_expr: str  # documentation only — APScheduler wiring in scheduler/__init__.py

    @abstractmethod
    async def scan(self) -> list[ProposedAction]:
        """Scan the database and return a list of proposed actions.

        Must be idempotent: re-scanning the same state should produce the same
        proposals (callers may de-duplicate by trigger_reason + customer_id).
        """

    async def run_once(self) -> int:
        """Scan and persist proposed actions. Returns count of rows written."""
        _log.info("proactive.scan.start", agent=self.name)
        try:
            proposals = await self.scan()
        except Exception as exc:
            _log.error("proactive.scan.failed", agent=self.name, error=str(exc))
            return 0

        if not proposals:
            _log.info("proactive.scan.empty", agent=self.name)
            return 0

        written = 0
        async with AsyncSessionLocal() as db:
            for proposal in proposals:
                row = ProactiveTrigger(
                    agent=self.name,
                    customer_id=proposal.customer_id,
                    trigger_reason=proposal.trigger_reason,
                    proposed_action=proposal.proposed_action,
                    status="proposed",
                    channel=proposal.channel,
                    created_at=datetime.now(timezone.utc),
                )
                db.add(row)
                written += 1
            await db.commit()

        _log.info("proactive.scan.done", agent=self.name, written=written)
        return written
