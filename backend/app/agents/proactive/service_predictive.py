"""Service Predictive Agent — scans all VINs for service needs.

Cron: 0 3 * * *  (3am daily)

Scan logic:
  1. Load all vehicles from the DB.
  2. For each vehicle, call get_battery_health (EV) or get_service_status (any).
  3. If predicted-failure score > 0.7 OR last service > 8 months ago, propose a
     service booking.

Phase C scope: writes ProposedAction rows. The service booking is proposed, not made.
"""

from __future__ import annotations

from datetime import datetime, timedelta, timezone

import structlog
from sqlalchemy import select

from app.agents.proactive.base import ProactiveAgent, ProposedAction
from app.db.session import AsyncSessionLocal
import app.adapters.tata_power_ez as _tata_ez
import app.adapters.dealer_dms as _dealer_dms

_log = structlog.get_logger(__name__)

# Thresholds
_FAILURE_SCORE_THRESHOLD = 0.7
_SERVICE_INTERVAL_MONTHS = 8


def _months_ago(months: int) -> datetime:
    return datetime.now(timezone.utc) - timedelta(days=months * 30)


class ServicePredictiveAgent(ProactiveAgent):
    """Proactively identifies vehicles that need service attention."""

    name = "service_predictive"
    cron_expr = "0 3 * * *"

    async def scan(self) -> list[ProposedAction]:
        """Scan all VINs and propose service bookings for at-risk vehicles."""
        proposals: list[ProposedAction] = []

        try:
            from app.db.models import Vehicle, Customer

            async with AsyncSessionLocal() as db:
                rows = await db.execute(
                    select(
                        Vehicle.vin,
                        Vehicle.customer_id,
                        Vehicle.model_id,
                        Vehicle.variant,
                        Vehicle.battery_kwh,
                        Vehicle.purchase_date,
                        Customer.city.label("customer_city"),
                        Customer.name.label("customer_name"),
                    )
                    .join(Customer, Vehicle.customer_id == Customer.id)
                    .limit(200)
                )
                vehicles = rows.all()

            for row in vehicles:
                vin = row.vin
                customer_id = row.customer_id
                model_id = row.model_id
                is_ev = row.battery_kwh is not None

                failure_score = 0.0
                reason_parts: list[str] = []
                meta: dict = {
                    "vin": vin,
                    "model_id": model_id,
                    "customer_id": customer_id,
                }

                # Check battery health for EVs
                if is_ev:
                    try:
                        bh = await _tata_ez.get_battery_health(vin)
                        soh = bh.get("state_of_health_pct", 100) / 100.0
                        failure_score = max(failure_score, 1.0 - soh)
                        if failure_score > _FAILURE_SCORE_THRESHOLD:
                            reason_parts.append(
                                f"Battery SoH at {bh.get('state_of_health_pct', 'N/A')}%"
                            )
                        meta["battery_health"] = bh
                    except Exception as exc:
                        _log.debug("service_predictive.battery_health_failed", vin=vin, error=str(exc))

                # Check service status for all vehicles
                try:
                    status = await _dealer_dms.get_service_status(vin)
                    last_service_date_str = status.get("last_service_date")
                    if last_service_date_str:
                        try:
                            last_service = datetime.fromisoformat(last_service_date_str.replace("Z", "+00:00"))
                            if last_service.tzinfo is None:
                                last_service = last_service.replace(tzinfo=timezone.utc)
                            if last_service < _months_ago(_SERVICE_INTERVAL_MONTHS):
                                failure_score = max(failure_score, 0.8)
                                months_since = (
                                    datetime.now(timezone.utc) - last_service
                                ).days // 30
                                reason_parts.append(
                                    f"Last service {months_since} months ago (threshold: {_SERVICE_INTERVAL_MONTHS})"
                                )
                        except (ValueError, TypeError):
                            pass
                    meta["service_status"] = status
                except Exception as exc:
                    _log.debug("service_predictive.service_status_failed", vin=vin, error=str(exc))

                if failure_score < _FAILURE_SCORE_THRESHOLD and not reason_parts:
                    continue

                trigger_reason = "; ".join(reason_parts) if reason_parts else (
                    f"Predicted failure score {failure_score:.2f} exceeds threshold"
                )

                proposals.append(
                    ProposedAction(
                        customer_id=customer_id,
                        trigger_reason=trigger_reason,
                        proposed_action={
                            "type": "service_booking_proposal",
                            "vin": vin,
                            "model_id": model_id,
                            "failure_score": round(failure_score, 3),
                            "reasons": reason_parts,
                            "preferred_city": row.customer_city,
                            "customer_name": row.customer_name,
                            "service_type": "predictive_maintenance",
                            "meta": meta,
                        },
                        channel="in_app",
                    )
                )

        except Exception as exc:
            _log.error("service_predictive.scan.error", error=str(exc))

        return proposals
