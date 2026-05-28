"""Phase C proactive agent tests.

Tests per C.6:
  - LeadNurtureAgent.scan() returns ProposedAction for abandoned sessions with model interest
  - ServicePredictiveAgent.scan() returns ProposedAction for vehicles with high failure score
  - WarrantyWatchAgent.scan() returns ProposedAction for expiring warranties
  - run_once() persists proposed actions to DB
  - run_once() returns count of written rows
"""

from __future__ import annotations

import os
from datetime import date, datetime, timedelta, timezone
from unittest.mock import AsyncMock, MagicMock, patch

import pytest

os.environ["PROVIDER_USE_MOCKS"] = "true"


# ---------------------------------------------------------------------------
# Lead Nurture Agent tests
# ---------------------------------------------------------------------------


@pytest.mark.asyncio
async def test_lead_nurture_returns_proposal_for_abandoned_session():
    """LeadNurtureAgent.scan() returns a proposal when an abandoned session has model interest."""
    from app.agents.proactive.lead_nurture import LeadNurtureAgent

    agent = LeadNurtureAgent()
    assert agent.name == "lead_nurture"
    assert agent.cron_expr == "*/30 * * * *"

    # Seed data: one session, last turn 36h ago, mentioned "nexon", no test drive
    last_turn_at = datetime.now(timezone.utc) - timedelta(hours=36)

    mock_row = MagicMock()
    mock_row.session_id = "sess-abandoned-001"
    mock_row.customer_id = "cust_priya_002"
    mock_row.last_turn_at = last_turn_at
    mock_row.all_text = "I am interested in a nexon ev for my commute"
    mock_row.customer_name = "Priya Sharma"
    mock_row.customer_city = "Bengaluru"

    mock_db = MagicMock()
    mock_db.__aenter__ = AsyncMock(return_value=mock_db)
    mock_db.__aexit__ = AsyncMock(return_value=False)

    # execute returns rows for the main query
    execute_result = MagicMock()
    execute_result.all = MagicMock(return_value=[mock_row])
    mock_db.execute = AsyncMock(return_value=execute_result)

    # scalar for existing booking check returns None (no booking)
    mock_db.scalar = AsyncMock(return_value=None)

    with patch("app.agents.proactive.lead_nurture.AsyncSessionLocal", return_value=mock_db):
        proposals = await agent.scan()

    assert len(proposals) >= 1
    proposal = proposals[0]
    assert proposal.customer_id == "cust_priya_002"
    assert "nexon" in proposal.trigger_reason.lower() or "Nexon" in proposal.proposed_action.get("model_mentioned", "")
    assert proposal.channel == "whatsapp"
    assert proposal.proposed_action["type"] == "whatsapp_followup"


@pytest.mark.asyncio
async def test_lead_nurture_skips_session_without_model_interest():
    """LeadNurtureAgent.scan() skips sessions with no model keyword in text."""
    from app.agents.proactive.lead_nurture import LeadNurtureAgent

    agent = LeadNurtureAgent()

    last_turn_at = datetime.now(timezone.utc) - timedelta(hours=36)

    mock_row = MagicMock()
    mock_row.session_id = "sess-no-model"
    mock_row.customer_id = "cust_001"
    mock_row.last_turn_at = last_turn_at
    mock_row.all_text = "what is the weather today"  # no model mention
    mock_row.customer_name = "Test User"
    mock_row.customer_city = "Mumbai"

    mock_db = MagicMock()
    mock_db.__aenter__ = AsyncMock(return_value=mock_db)
    mock_db.__aexit__ = AsyncMock(return_value=False)

    execute_result = MagicMock()
    execute_result.all = MagicMock(return_value=[mock_row])
    mock_db.execute = AsyncMock(return_value=execute_result)
    mock_db.scalar = AsyncMock(return_value=None)

    with patch("app.agents.proactive.lead_nurture.AsyncSessionLocal", return_value=mock_db):
        proposals = await agent.scan()

    assert len(proposals) == 0, "No model interest → no proposal"


@pytest.mark.asyncio
async def test_lead_nurture_skips_if_test_drive_exists():
    """LeadNurtureAgent.scan() skips customers who already have a test drive booking."""
    from app.agents.proactive.lead_nurture import LeadNurtureAgent

    agent = LeadNurtureAgent()

    last_turn_at = datetime.now(timezone.utc) - timedelta(hours=36)

    mock_row = MagicMock()
    mock_row.session_id = "sess-has-booking"
    mock_row.customer_id = "cust_with_booking"
    mock_row.last_turn_at = last_turn_at
    mock_row.all_text = "I want a curvv ev test drive"
    mock_row.customer_name = "Arjun"
    mock_row.customer_city = "Hyderabad"

    mock_db = MagicMock()
    mock_db.__aenter__ = AsyncMock(return_value=mock_db)
    mock_db.__aexit__ = AsyncMock(return_value=False)

    execute_result = MagicMock()
    execute_result.all = MagicMock(return_value=[mock_row])
    mock_db.execute = AsyncMock(return_value=execute_result)

    # booking exists
    mock_booking = MagicMock()
    mock_db.scalar = AsyncMock(return_value=mock_booking)

    with patch("app.agents.proactive.lead_nurture.AsyncSessionLocal", return_value=mock_db):
        proposals = await agent.scan()

    assert len(proposals) == 0, "Existing test drive booking → no proposal"


# ---------------------------------------------------------------------------
# Service Predictive Agent tests
# ---------------------------------------------------------------------------


@pytest.mark.asyncio
async def test_service_predictive_returns_proposal_for_low_battery_health():
    """ServicePredictiveAgent.scan() proposes service when battery health is low."""
    from app.agents.proactive.service_predictive import ServicePredictiveAgent

    agent = ServicePredictiveAgent()
    assert agent.name == "service_predictive"
    assert agent.cron_expr == "0 3 * * *"

    mock_vehicle = MagicMock()
    mock_vehicle.vin = "MAT517305RAF22118"
    mock_vehicle.customer_id = "cust_priya_002"
    mock_vehicle.model_id = "nexon_ev"
    mock_vehicle.variant = "Empowered+ LR"
    mock_vehicle.battery_kwh = 40.5  # EV
    mock_vehicle.purchase_date = date(2022, 6, 1)
    mock_vehicle.customer_city = "Bengaluru"
    mock_vehicle.customer_name = "Priya Sharma"

    mock_db = MagicMock()
    mock_db.__aenter__ = AsyncMock(return_value=mock_db)
    mock_db.__aexit__ = AsyncMock(return_value=False)

    execute_result = MagicMock()
    execute_result.all = MagicMock(return_value=[mock_vehicle])
    mock_db.execute = AsyncMock(return_value=execute_result)

    # Battery SoH = 20% (very low)
    low_battery = {"state_of_health_pct": 20, "cycle_count": 800}
    # Service status with recent service (< 8 months ago)
    recent_service = {
        "last_service_date": (datetime.now(timezone.utc) - timedelta(days=30)).isoformat(),
        "stage": "ready",
    }

    with (
        patch("app.agents.proactive.service_predictive.AsyncSessionLocal", return_value=mock_db),
        patch("app.agents.proactive.service_predictive._tata_ez.get_battery_health", AsyncMock(return_value=low_battery)),
        patch("app.agents.proactive.service_predictive._dealer_dms.get_service_status", AsyncMock(return_value=recent_service)),
    ):
        proposals = await agent.scan()

    assert len(proposals) >= 1
    proposal = proposals[0]
    assert proposal.customer_id == "cust_priya_002"
    assert proposal.proposed_action["vin"] == "MAT517305RAF22118"
    assert proposal.proposed_action["failure_score"] > 0.7


@pytest.mark.asyncio
async def test_service_predictive_returns_proposal_for_overdue_service():
    """ServicePredictiveAgent.scan() proposes service when last service > 8 months ago."""
    from app.agents.proactive.service_predictive import ServicePredictiveAgent

    agent = ServicePredictiveAgent()

    mock_vehicle = MagicMock()
    mock_vehicle.vin = "ICE_VIN_001"
    mock_vehicle.customer_id = "cust_001"
    mock_vehicle.model_id = "harrier"
    mock_vehicle.variant = "XZ+"
    mock_vehicle.battery_kwh = None  # ICE — not EV
    mock_vehicle.purchase_date = date(2021, 1, 1)
    mock_vehicle.customer_city = "Delhi"
    mock_vehicle.customer_name = "Raj Kumar"

    mock_db = MagicMock()
    mock_db.__aenter__ = AsyncMock(return_value=mock_db)
    mock_db.__aexit__ = AsyncMock(return_value=False)

    execute_result = MagicMock()
    execute_result.all = MagicMock(return_value=[mock_vehicle])
    mock_db.execute = AsyncMock(return_value=execute_result)

    # Last service was 10 months ago
    old_service = {
        "last_service_date": (datetime.now(timezone.utc) - timedelta(days=300)).isoformat(),
        "stage": "ready",
    }

    with (
        patch("app.agents.proactive.service_predictive.AsyncSessionLocal", return_value=mock_db),
        patch("app.agents.proactive.service_predictive._dealer_dms.get_service_status", AsyncMock(return_value=old_service)),
        patch("app.agents.proactive.service_predictive._tata_ez.get_battery_health", AsyncMock(side_effect=Exception("not EV"))),
    ):
        proposals = await agent.scan()

    assert len(proposals) >= 1
    assert proposals[0].proposed_action["service_type"] == "predictive_maintenance"


@pytest.mark.asyncio
async def test_service_predictive_healthy_vehicle_no_proposal():
    """ServicePredictiveAgent.scan() skips healthy vehicles."""
    from app.agents.proactive.service_predictive import ServicePredictiveAgent

    agent = ServicePredictiveAgent()

    mock_vehicle = MagicMock()
    mock_vehicle.vin = "HEALTHY_VIN"
    mock_vehicle.customer_id = "cust_healthy"
    mock_vehicle.model_id = "punch"
    mock_vehicle.variant = "Creative"
    mock_vehicle.battery_kwh = None
    mock_vehicle.purchase_date = date(2023, 1, 1)
    mock_vehicle.customer_city = "Pune"
    mock_vehicle.customer_name = "Healthy User"

    mock_db = MagicMock()
    mock_db.__aenter__ = AsyncMock(return_value=mock_db)
    mock_db.__aexit__ = AsyncMock(return_value=False)

    execute_result = MagicMock()
    execute_result.all = MagicMock(return_value=[mock_vehicle])
    mock_db.execute = AsyncMock(return_value=execute_result)

    # Service was 1 month ago — well within interval
    healthy_service = {
        "last_service_date": (datetime.now(timezone.utc) - timedelta(days=30)).isoformat(),
        "stage": "ready",
    }

    with (
        patch("app.agents.proactive.service_predictive.AsyncSessionLocal", return_value=mock_db),
        patch("app.agents.proactive.service_predictive._dealer_dms.get_service_status", AsyncMock(return_value=healthy_service)),
        patch("app.agents.proactive.service_predictive._tata_ez.get_battery_health", AsyncMock(side_effect=Exception("not EV"))),
    ):
        proposals = await agent.scan()

    assert len(proposals) == 0


# ---------------------------------------------------------------------------
# Warranty Watch Agent tests
# ---------------------------------------------------------------------------


@pytest.mark.asyncio
async def test_warranty_watch_returns_proposal_for_expiring_warranty():
    """WarrantyWatchAgent.scan() proposes AMC renewal for warranties expiring in 60 days."""
    from app.agents.proactive.warranty_watch import WarrantyWatchAgent

    agent = WarrantyWatchAgent()
    assert agent.name == "warranty_watch"
    assert agent.cron_expr == "0 4 * * 1"

    today = date.today()
    expiry = today + timedelta(days=30)  # expires in 30 days

    mock_vehicle = MagicMock()
    mock_vehicle.vin = "WARRANTY_VIN_001"
    mock_vehicle.customer_id = "cust_warranty_001"
    mock_vehicle.model_id = "curvv_ev"
    mock_vehicle.variant = "Empowered X 55"
    mock_vehicle.warranty_until = expiry
    mock_vehicle.customer_name = "Meena Iyer"
    mock_vehicle.customer_city = "Chennai"
    mock_vehicle.customer_email = "meena@example.com"

    mock_db = MagicMock()
    mock_db.__aenter__ = AsyncMock(return_value=mock_db)
    mock_db.__aexit__ = AsyncMock(return_value=False)

    execute_result = MagicMock()
    execute_result.all = MagicMock(return_value=[mock_vehicle])
    mock_db.execute = AsyncMock(return_value=execute_result)

    with patch("app.agents.proactive.warranty_watch.AsyncSessionLocal", return_value=mock_db):
        proposals = await agent.scan()

    assert len(proposals) >= 1
    proposal = proposals[0]
    assert proposal.customer_id == "cust_warranty_001"
    assert proposal.proposed_action["type"] == "amc_renewal_offer"
    assert proposal.proposed_action["days_until_expiry"] == 30
    assert proposal.channel == "email"


@pytest.mark.asyncio
async def test_warranty_watch_skips_non_expiring_warranty():
    """WarrantyWatchAgent.scan() skips warranties not expiring within 60 days."""
    from app.agents.proactive.warranty_watch import WarrantyWatchAgent

    agent = WarrantyWatchAgent()

    mock_db = MagicMock()
    mock_db.__aenter__ = AsyncMock(return_value=mock_db)
    mock_db.__aexit__ = AsyncMock(return_value=False)

    # Return empty result (warranty 200 days away wouldn't be returned by the DB query)
    execute_result = MagicMock()
    execute_result.all = MagicMock(return_value=[])
    mock_db.execute = AsyncMock(return_value=execute_result)

    with patch("app.agents.proactive.warranty_watch.AsyncSessionLocal", return_value=mock_db):
        proposals = await agent.scan()

    assert len(proposals) == 0


# ---------------------------------------------------------------------------
# ProactiveAgent.run_once() tests
# ---------------------------------------------------------------------------


@pytest.mark.asyncio
async def test_run_once_persists_proposals_to_db():
    """run_once() writes ProposedAction rows to proactive_triggers."""
    from app.agents.proactive.warranty_watch import WarrantyWatchAgent
    from app.agents.proactive.base import ProposedAction

    agent = WarrantyWatchAgent()

    # Override scan to return one proposal
    async def _mock_scan():
        return [
            ProposedAction(
                customer_id="cust_001",
                trigger_reason="Test warranty expiry",
                proposed_action={"type": "amc_renewal_offer"},
                channel="email",
            )
        ]

    rows_added = []

    mock_db = MagicMock()
    mock_db.__aenter__ = AsyncMock(return_value=mock_db)
    mock_db.__aexit__ = AsyncMock(return_value=False)
    mock_db.add = MagicMock(side_effect=lambda r: rows_added.append(r))
    mock_db.commit = AsyncMock()

    with (
        patch.object(agent, "scan", side_effect=_mock_scan),
        patch("app.agents.proactive.base.AsyncSessionLocal", return_value=mock_db),
    ):
        count = await agent.run_once()

    assert count == 1
    assert len(rows_added) == 1
    assert rows_added[0].agent == "warranty_watch"
    assert rows_added[0].status == "proposed"


@pytest.mark.asyncio
async def test_run_once_returns_zero_on_empty_scan():
    """run_once() returns 0 when scan produces no proposals."""
    from app.agents.proactive.lead_nurture import LeadNurtureAgent

    agent = LeadNurtureAgent()

    async def _empty_scan():
        return []

    with patch.object(agent, "scan", side_effect=_empty_scan):
        count = await agent.run_once()

    assert count == 0


@pytest.mark.asyncio
async def test_run_once_handles_scan_exception():
    """run_once() returns 0 and does not crash when scan raises an exception."""
    from app.agents.proactive.service_predictive import ServicePredictiveAgent

    agent = ServicePredictiveAgent()

    async def _failing_scan():
        raise RuntimeError("Simulated scan failure")

    with patch.object(agent, "scan", side_effect=_failing_scan):
        count = await agent.run_once()

    assert count == 0
