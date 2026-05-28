"""Lead Nurture Agent — re-engages abandoned sessions older than 24h.

Cron: */30 * * * *  (every 30 minutes)

Scan logic:
  1. Find sessions with no turns in the last 24h (ended_at IS NULL or last turn old).
  2. For each session, check if the last user message mentioned a model name.
  3. If the customer has no test drive booking, propose a WhatsApp follow-up with
     a refined EMI estimate.

Phase C scope: writes ProposedAction rows. Does NOT send WhatsApp — that is follow-up.
"""

from __future__ import annotations

from datetime import datetime, timedelta, timezone

import structlog
from sqlalchemy import select, and_, func, text

from app.agents.proactive.base import ProactiveAgent, ProposedAction
from app.db.session import AsyncSessionLocal

_log = structlog.get_logger(__name__)

# Model keywords we look for in user messages to detect model interest
_MODEL_KEYWORDS = [
    "nexon", "curvv", "punch", "tiago", "altroz", "harrier", "safari",
    "sierra", "avinya", "tigor",
]


class LeadNurtureAgent(ProactiveAgent):
    """Re-engages customers who showed model interest but haven't booked a test drive."""

    name = "lead_nurture"
    cron_expr = "*/30 * * * *"

    async def scan(self) -> list[ProposedAction]:
        """Scan for abandoned sessions with model interest and no test drive."""
        proposals: list[ProposedAction] = []
        cutoff = datetime.now(timezone.utc) - timedelta(hours=24)

        try:
            from app.db.models import Session, Turn, Booking, Customer
            async with AsyncSessionLocal() as db:
                # Sessions that have at least one turn (i.e. user engaged) but
                # their most recent turn is older than 24h
                subq_last_turn = (
                    select(
                        Turn.session_id,
                        func.max(Turn.created_at).label("last_turn_at"),
                        func.string_agg(Turn.text, " ").label("all_text"),
                    )
                    .where(Turn.role == "user")
                    .group_by(Turn.session_id)
                    .subquery()
                )

                rows = await db.execute(
                    select(
                        Session.id.label("session_id"),
                        Session.customer_id,
                        subq_last_turn.c.last_turn_at,
                        subq_last_turn.c.all_text,
                        Customer.name.label("customer_name"),
                        Customer.city.label("customer_city"),
                    )
                    .join(subq_last_turn, Session.id == subq_last_turn.c.session_id)
                    .outerjoin(Customer, Session.customer_id == Customer.id)
                    .where(
                        and_(
                            subq_last_turn.c.last_turn_at < cutoff,
                            Session.ended_at.is_(None),
                        )
                    )
                    .limit(50)
                )
                sessions = rows.all()

                for row in sessions:
                    session_id = row.session_id
                    customer_id = row.customer_id
                    all_text = (row.all_text or "").lower()
                    customer_name = row.customer_name or "Valued Customer"
                    customer_city = row.customer_city or "your city"

                    # Check for model keywords in the conversation
                    mentioned_model: str | None = None
                    for keyword in _MODEL_KEYWORDS:
                        if keyword in all_text:
                            mentioned_model = keyword.title()
                            break

                    if mentioned_model is None:
                        # No model interest detected — skip
                        continue

                    # Check: does this customer already have a test drive booking?
                    if customer_id:
                        existing = await db.scalar(
                            select(Booking)
                            .where(
                                and_(
                                    Booking.customer_id == customer_id,
                                    Booking.type == "test_drive",
                                    Booking.status.in_(["confirmed", "pending"]),
                                )
                            )
                        )
                        if existing:
                            continue  # Already booked — don't nudge

                    # Build proposed WhatsApp message
                    message_text = (
                        f"Hi {customer_name}! You were exploring the Tata {mentioned_model} "
                        f"recently. Our team noticed you haven't booked a test drive yet. "
                        f"We'd love to bring the {mentioned_model} to you in {customer_city} — "
                        f"EMI from ₹18,500/month. Want to schedule a slot?"
                    )

                    proposals.append(
                        ProposedAction(
                            customer_id=customer_id,
                            trigger_reason=(
                                f"Session {session_id} abandoned >24h with {mentioned_model} "
                                f"interest and no test drive booking."
                            ),
                            proposed_action={
                                "type": "whatsapp_followup",
                                "session_id": session_id,
                                "model_mentioned": mentioned_model,
                                "message": message_text,
                                "emi_estimate_inr": 18500,
                            },
                            channel="whatsapp",
                        )
                    )

        except Exception as exc:
            _log.error("lead_nurture.scan.error", error=str(exc))

        return proposals
