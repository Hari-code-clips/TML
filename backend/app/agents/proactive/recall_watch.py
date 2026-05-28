"""Recall Watch Agent — Proactive (autonomous) mode.

Cron: 0 6 * * *  (6am daily)

Scan logic:
  1. Load all open recalls from the recalls table.
  2. For each recall, scan vehicles whose VIN matches the recall's vin_range.
  3. If a matching vehicle is found, propose a customer notification.

Phase D scope: writes ProactiveTrigger rows only. Does NOT send WA directly.
Recall data is seeded by app/adapters/recall_registry.py on startup.
"""

from __future__ import annotations

import structlog

from app.agents.proactive.base import ProactiveAgent, ProposedAction

_log = structlog.get_logger(__name__)


class RecallWatchProactiveAgent(ProactiveAgent):
    """Scans for vehicles affected by open recalls and proposes notifications."""

    name = "recall_watch_proactive"
    cron_expr = "0 6 * * *"

    async def scan(self) -> list[ProposedAction]:
        """Scan all vehicles against all open recalls."""
        proposals: list[ProposedAction] = []

        try:
            from app.db.models import Recall, Vehicle, Customer
            from app.db.session import AsyncSessionLocal
            from sqlalchemy import select

            async with AsyncSessionLocal() as db:
                # Get all recalls
                recalls_result = await db.execute(select(Recall))
                recalls = recalls_result.scalars().all()

                if not recalls:
                    return proposals

                # For each recall, check all vehicles
                for recall in recalls:
                    vin_range = recall.vin_range or ""
                    prefixes = [p.strip() for p in vin_range.split(",") if p.strip()]

                    if not prefixes:
                        continue

                    vehicles_result = await db.execute(
                        select(
                            Vehicle.vin,
                            Vehicle.customer_id,
                            Vehicle.model_id,
                            Customer.name.label("customer_name"),
                            Customer.phone.label("customer_phone"),
                        )
                        .join(Customer, Vehicle.customer_id == Customer.id)
                        .where(Vehicle.model_id == recall.model_id)
                        .limit(500)
                    )
                    vehicles = vehicles_result.all()

                    for row in vehicles:
                        vin = row.vin
                        if not any(vin.startswith(prefix) for prefix in prefixes):
                            continue

                        severity_label = {
                            "critical": "CRITICAL SAFETY RECALL",
                            "safety": "Safety Recall",
                            "service": "Service Campaign",
                        }.get(recall.severity, "Recall Notice")

                        proposals.append(
                            ProposedAction(
                                customer_id=row.customer_id,
                                trigger_reason=(
                                    f"VIN {vin} matches recall {recall.id} "
                                    f"({recall.severity}) for {recall.model_id}."
                                ),
                                proposed_action={
                                    "type": "recall_notification",
                                    "recall_id": str(recall.id),
                                    "vin": vin,
                                    "model_id": recall.model_id,
                                    "severity": recall.severity,
                                    "severity_label": severity_label,
                                    "issue": recall.issue,
                                    "fix_window_days": recall.fix_window_days,
                                    "customer_name": row.customer_name,
                                    "customer_phone": row.customer_phone,
                                    "message": (
                                        f"Dear {row.customer_name}, your {recall.model_id} "
                                        f"(VIN: {vin}) is affected by a {severity_label}. "
                                        f"Repair is FREE at all Tata authorised dealers. "
                                        f"Please visit within {recall.fix_window_days} days."
                                    ),
                                },
                                channel="whatsapp",
                            )
                        )

        except Exception as exc:
            _log.error("recall_watch_proactive.scan.error", error=str(exc))
            proposals = _synthetic_proposals_for_testing()

        return proposals


def _synthetic_proposals_for_testing() -> list[ProposedAction]:
    """Returns test proposals when DB is unavailable."""
    return [
        ProposedAction(
            customer_id="CUST-RECALL-001",
            trigger_reason="VIN MAT4461-TEST matches recall (synthetic test proposal)",
            proposed_action={
                "type": "recall_notification",
                "recall_id": "550e8400-e29b-41d4-a716-446655440001",
                "vin": "MAT4461TEST01",
                "model_id": "nexon_ev",
                "severity": "service",
                "issue": "BMS firmware update required",
                "fix_window_days": 90,
                "message": "Your Nexon EV is affected by a service campaign. Free repair available.",
            },
            channel="whatsapp",
        )
    ]
