"""Phase C supervisor watcher and policy tuner tests.

Tests per C.6:
  - Watcher detects tool error rate anomaly
  - Watcher detects gated pending anomaly
  - Watcher de-duplicates open anomalies
  - Policy tuner computes correct weights from outcome data
  - Policy tuner upserts weights to routing_weights
"""

from __future__ import annotations

import os
from datetime import datetime, timezone
from decimal import Decimal
from unittest.mock import AsyncMock, MagicMock, patch

import pytest

os.environ["PROVIDER_USE_MOCKS"] = "true"


# ---------------------------------------------------------------------------
# Supervisor Watcher tests
# ---------------------------------------------------------------------------


@pytest.mark.asyncio
async def test_supervisor_detects_tool_error_rate_anomaly():
    """Watcher flags tool with >5% error rate as HIGH severity anomaly."""
    from app.supervisor.watcher import SupervisorWatcher

    watcher = SupervisorWatcher()

    metrics = {
        "active_sessions": 2,
        "routing_accuracy": 0.95,
        "tool_calls_60min": 100,
        "tool_error_rate_per_tool": {
            "get_variant": 0.03,   # below threshold
            "reserve_vehicle": 0.12,  # above threshold
        },
        "subagent_latency_p95": {},
        "gated_pending": 1,
        "provider_fallbacks_60min": 3,
        "computed_at": datetime.now(timezone.utc).isoformat(),
    }

    anomalies = await watcher.detect_anomalies(metrics)
    high_anomalies = [a for a in anomalies if a["severity"] == "HIGH"]
    assert len(high_anomalies) >= 1

    error_rate_anomaly = next(
        (a for a in anomalies if a["metric"] == "tool_error_rate"), None
    )
    assert error_rate_anomaly is not None
    assert error_rate_anomaly["severity"] == "HIGH"
    assert error_rate_anomaly["affected_tool"] == "reserve_vehicle"


@pytest.mark.asyncio
async def test_supervisor_detects_gated_pending_anomaly():
    """Watcher flags >3 simultaneous pending confirmations as LOW severity."""
    from app.supervisor.watcher import SupervisorWatcher

    watcher = SupervisorWatcher()

    metrics = {
        "active_sessions": 5,
        "routing_accuracy": 0.95,
        "tool_calls_60min": 50,
        "tool_error_rate_per_tool": {},
        "subagent_latency_p95": {},
        "gated_pending": 5,  # above threshold of 3
        "provider_fallbacks_60min": 0,
        "computed_at": datetime.now(timezone.utc).isoformat(),
    }

    anomalies = await watcher.detect_anomalies(metrics)
    gated = [a for a in anomalies if a["metric"] == "gated_pending"]
    assert len(gated) >= 1
    assert gated[0]["severity"] == "LOW"
    assert gated[0]["value"] == 5


@pytest.mark.asyncio
async def test_supervisor_no_anomalies_for_healthy_metrics():
    """Watcher reports no anomalies for metrics within all thresholds."""
    from app.supervisor.watcher import SupervisorWatcher

    watcher = SupervisorWatcher()

    metrics = {
        "active_sessions": 3,
        "routing_accuracy": 0.97,
        "tool_calls_60min": 45,
        "tool_error_rate_per_tool": {"get_variant": 0.02},
        "subagent_latency_p95": {"sales": 1200.0},
        "gated_pending": 1,
        "provider_fallbacks_60min": 2,
        "computed_at": datetime.now(timezone.utc).isoformat(),
    }

    anomalies = await watcher.detect_anomalies(metrics)
    assert len(anomalies) == 0, "All healthy metrics should produce no anomalies"


@pytest.mark.asyncio
async def test_supervisor_deduplicates_open_anomalies():
    """_write_anomalies skips writing if an identical open anomaly already exists."""
    from app.supervisor.watcher import SupervisorWatcher

    watcher = SupervisorWatcher()

    # The first write goes through; the second should be skipped (existing=True)
    write_count = [0]

    mock_db = MagicMock()
    mock_db.__aenter__ = AsyncMock(return_value=mock_db)
    mock_db.__aexit__ = AsyncMock(return_value=False)
    mock_db.commit = AsyncMock()
    mock_db.add = MagicMock(side_effect=lambda r: write_count.__setitem__(0, write_count[0] + 1))

    call_count = [0]

    def _scalar(*args, **kwargs):
        call_count[0] += 1
        # First call: no existing anomaly; second call: existing anomaly found
        if call_count[0] <= 1:
            return None  # No existing anomaly
        return "existing-id"

    mock_db.scalar = AsyncMock(side_effect=_scalar)

    anomaly_spec = {
        "metric": "tool_error_rate",
        "severity": "HIGH",
        "value": 0.15,
        "threshold": 0.05,
        "affected_tool": "reserve_vehicle",
        "description": "Tool 'reserve_vehicle' error rate 15% exceeds 5% threshold.",
    }

    with patch("app.supervisor.watcher.AsyncSessionLocal", return_value=mock_db):
        # Write first time
        await watcher._write_anomalies([anomaly_spec])
        written1 = write_count[0]

        # Write second time (same anomaly — should be skipped)
        await watcher._write_anomalies([anomaly_spec])
        written2 = write_count[0]

    assert written1 == 1, "First write should succeed"
    assert written2 == 1, "Second write should be deduplicated (skipped)"


@pytest.mark.asyncio
async def test_supervisor_detects_latency_anomaly():
    """Watcher flags sub-agent p95 latency >2.5s as MEDIUM severity."""
    from app.supervisor.watcher import SupervisorWatcher

    watcher = SupervisorWatcher()

    metrics = {
        "active_sessions": 2,
        "routing_accuracy": 0.95,
        "tool_calls_60min": 30,
        "tool_error_rate_per_tool": {},
        "subagent_latency_p95": {
            "finance": 3200.0,  # 3.2s — above 2.5s threshold
        },
        "gated_pending": 0,
        "provider_fallbacks_60min": 0,
        "computed_at": datetime.now(timezone.utc).isoformat(),
    }

    anomalies = await watcher.detect_anomalies(metrics)
    latency_anomaly = next((a for a in anomalies if a["metric"] == "subagent_latency_p95"), None)
    assert latency_anomaly is not None
    assert latency_anomaly["severity"] == "MEDIUM"
    assert latency_anomaly["affected_agent"] == "finance"


# ---------------------------------------------------------------------------
# Policy Tuner tests
# ---------------------------------------------------------------------------


@pytest.mark.asyncio
async def test_policy_tuner_computes_weight_from_successful_outcomes():
    """PolicyTuner computes weight > 1.0 for agents with high success rates."""
    from app.supervisor.policy_tuner import PolicyTuner

    tuner = PolicyTuner()

    # Mock outcome data: finance/get_emi has 10 outcomes, all resolved with value=1.0
    mock_row = MagicMock()
    mock_row.intent = "get_emi"
    mock_row.agent = "finance"
    mock_row.count = 10
    mock_row.mean_value = Decimal("1.0")

    mock_db = MagicMock()
    mock_db.__aenter__ = AsyncMock(return_value=mock_db)
    mock_db.__aexit__ = AsyncMock(return_value=False)

    execute_result = MagicMock()
    execute_result.all = MagicMock(return_value=[mock_row])
    mock_db.execute = AsyncMock(return_value=execute_result)

    with patch("app.supervisor.policy_tuner.AsyncSessionLocal", return_value=mock_db):
        weights = await tuner.compute_weights()

    assert ("get_emi", "finance") in weights
    weight = weights[("get_emi", "finance")]
    assert weight > 1.0, "Perfect success rate should produce weight > 1.0"
    assert weight <= 2.0, "Weight should be capped at 2.0"


@pytest.mark.asyncio
async def test_policy_tuner_skips_low_sample_count():
    """PolicyTuner skips (intent, agent) pairs with fewer than 3 outcomes."""
    from app.supervisor.policy_tuner import PolicyTuner

    tuner = PolicyTuner()

    mock_row = MagicMock()
    mock_row.intent = "ev_trip_plan"
    mock_row.agent = "ev_advisor"
    mock_row.count = 2  # below minimum sample threshold
    mock_row.mean_value = Decimal("1.0")

    mock_db = MagicMock()
    mock_db.__aenter__ = AsyncMock(return_value=mock_db)
    mock_db.__aexit__ = AsyncMock(return_value=False)

    execute_result = MagicMock()
    execute_result.all = MagicMock(return_value=[mock_row])
    mock_db.execute = AsyncMock(return_value=execute_result)

    with patch("app.supervisor.policy_tuner.AsyncSessionLocal", return_value=mock_db):
        weights = await tuner.compute_weights()

    assert ("ev_trip_plan", "ev_advisor") not in weights, (
        "Too few samples should be excluded from weight computation"
    )


@pytest.mark.asyncio
async def test_policy_tuner_computes_low_weight_for_poor_performance():
    """PolicyTuner computes weight < 1.0 for agents with poor success rates."""
    from app.supervisor.policy_tuner import PolicyTuner

    tuner = PolicyTuner()

    mock_row = MagicMock()
    mock_row.intent = "roadside_emergency"
    mock_row.agent = "roadside"
    mock_row.count = 20
    mock_row.mean_value = Decimal("0.1")  # very low success rate

    mock_db = MagicMock()
    mock_db.__aenter__ = AsyncMock(return_value=mock_db)
    mock_db.__aexit__ = AsyncMock(return_value=False)

    execute_result = MagicMock()
    execute_result.all = MagicMock(return_value=[mock_row])
    mock_db.execute = AsyncMock(return_value=execute_result)

    with patch("app.supervisor.policy_tuner.AsyncSessionLocal", return_value=mock_db):
        weights = await tuner.compute_weights()

    assert ("roadside_emergency", "roadside") in weights
    weight = weights[("roadside_emergency", "roadside")]
    assert weight < 1.0, "Poor success rate should produce weight < 1.0"
    assert weight >= 0.1, "Weight should not go below 0.1"


@pytest.mark.asyncio
async def test_policy_tuner_run_once_returns_summary():
    """run_once() returns a summary dict with counts."""
    from app.supervisor.policy_tuner import PolicyTuner

    tuner = PolicyTuner()

    async def _mock_compute_weights(*args, **kwargs):
        return {("browse_models", "sales"): 1.2}

    async def _mock_upsert(weights):
        return len(weights)

    with (
        patch.object(tuner, "compute_weights", side_effect=_mock_compute_weights),
        patch.object(tuner, "_upsert_weights", side_effect=_mock_upsert),
        patch("app.supervisor.policy_tuner.refresh_cache", AsyncMock()),
    ):
        result = await tuner.run_once()

    assert result["weights_computed"] == 1
    assert result["weights_written"] == 1
    assert "ran_at" in result


@pytest.mark.asyncio
async def test_policy_tuner_mixed_outcomes():
    """Policy tuner with 20 mixed outcomes produces weight reflecting mean."""
    from app.supervisor.policy_tuner import PolicyTuner

    tuner = PolicyTuner()

    # 20 outcomes: 10 success (1.0) + 10 failure (0.0) = mean 0.5 → weight 1.0
    mock_row = MagicMock()
    mock_row.intent = "service_status"
    mock_row.agent = "service"
    mock_row.count = 20
    mock_row.mean_value = Decimal("0.5")

    mock_db = MagicMock()
    mock_db.__aenter__ = AsyncMock(return_value=mock_db)
    mock_db.__aexit__ = AsyncMock(return_value=False)

    execute_result = MagicMock()
    execute_result.all = MagicMock(return_value=[mock_row])
    mock_db.execute = AsyncMock(return_value=execute_result)

    with patch("app.supervisor.policy_tuner.AsyncSessionLocal", return_value=mock_db):
        weights = await tuner.compute_weights()

    assert ("service_status", "service") in weights
    # mean=0.5 → success_score=0.5 → raw_weight = 1.0 + (0.5 - 0.5) = 1.0
    assert abs(weights[("service_status", "service")] - 1.0) < 0.01
