"""Warranty Watch Agent — surfaces AMC renewal offers for expiring warranties.

Cron: 0 4 * * 1  (Monday 4am)

Scan logic:
  1. Find all vehicles with warranty_until between today and today+60 days.
  2. For each qualifying customer, propose an AMC renewal offer.

Phase C scope: writes ProposedAction rows. Does NOT send messages.
"""

from __future__ import annotations

from datetime import date, timedelta

import structlog
from sqlalchemy import select, and_

from app.agents.proactive.base import ProactiveAgent, ProposedAction
from app.db.session import AsyncSessionLocal

_log = structlog.get_logger(__name__)

_WARRANTY_WINDOW_DAYS = 60


class WarrantyWatchAgent(ProactiveAgent):
    """Monitors warranty expiry dates and proposes AMC renewal outreach."""

    name = "warranty_watch"
    cron_expr = "0 4 * * 1"

    async def scan(self) -> list[ProposedAction]:
        """Scan vehicles with warranties expiring within the watch window."""
        proposals: list[ProposedAction] = []

        try:
            from app.db.models import Vehicle, Customer

            today = date.today()
            window_end = today + timedelta(days=_WARRANTY_WINDOW_DAYS)

            async with AsyncSessionLocal() as db:
                rows = await db.execute(
                    select(
                        Vehicle.vin,
                        Vehicle.customer_id,
                        Vehicle.model_id,
                        Vehicle.variant,
                        Vehicle.warranty_until,
                        Customer.name.label("customer_name"),
                        Customer.city.label("customer_city"),
                        Customer.email.label("customer_email"),
                    )
                    .join(Customer, Vehicle.customer_id == Customer.id)
                    .where(
                        and_(
                            Vehicle.warranty_until >= today,
                            Vehicle.warranty_until <= window_end,
                        )
                    )
                    .order_by(Vehicle.warranty_until)
                    .limit(200)
                )
                vehicles = rows.all()

            for row in vehicles:
                vin = row.vin
                days_until_expiry = (row.warranty_until - today).days

                # Estimate AMC pricing (placeholder; real adapter in Phase D)
                amc_price_inr = 18500  # typical 3-year AMC for Tata passenger

                proposals.append(
                    ProposedAction(
                        customer_id=row.customer_id,
                        trigger_reason=(
                            f"Warranty for {row.model_id} (VIN: {vin}) expires in "
                            f"{days_until_expiry} days on {row.warranty_until.isoformat()}."
                        ),
                        proposed_action={
                            "type": "amc_renewal_offer",
                            "vin": vin,
                            "model_id": row.model_id,
                            "variant": row.variant,
                            "warranty_until": row.warranty_until.isoformat(),
                            "days_until_expiry": days_until_expiry,
                            "amc_price_inr": amc_price_inr,
                            "customer_name": row.customer_name,
                            "customer_city": row.customer_city,
                            "customer_email": row.customer_email,
                            "offer_message": (
                                f"Your {row.model_id} warranty expires in {days_until_expiry} days. "
                                f"Protect your vehicle with a 3-year Tata AMC from ₹{amc_price_inr:,}/year."
                            ),
                        },
                        channel="email",
                    )
                )

        except Exception as exc:
            _log.error("warranty_watch.scan.error", error=str(exc))

        return proposals
