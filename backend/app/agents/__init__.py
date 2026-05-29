"""Agents package — imports all sub-agents to trigger registration at startup.

Import order matters: tools must be registered before agents that use them.
"""

# Sales agent (already registered in M1-M4)
import app.agents.sales.agent  # noqa: F401

# Phase B agents
import app.agents.finance.agent  # noqa: F401
import app.agents.ev_advisor.agent  # noqa: F401
import app.agents.subscription.agent  # noqa: F401
import app.agents.service.agent  # noqa: F401
import app.agents.documents.agent  # noqa: F401
import app.agents.roadside.agent  # noqa: F401
import app.agents.lifestyle_match.agent  # noqa: F401

# Phase D agents
import app.agents.visualizer.agent  # noqa: F401
import app.agents.test_drive_coach.agent  # noqa: F401
import app.agents.exchange_valuator.agent  # noqa: F401
import app.agents.document_agent.agent  # noqa: F401
import app.agents.delivery_tracker.agent  # noqa: F401
import app.agents.first_drive.agent  # noqa: F401
import app.agents.app_pairing.agent  # noqa: F401
import app.agents.home_charger.agent  # noqa: F401
import app.agents.recall_watch.agent  # noqa: F401
import app.agents.loaner_coordinator.agent  # noqa: F401
import app.agents.accident_helper.agent  # noqa: F401
import app.agents.warranty_watch.agent  # noqa: F401
import app.agents.upgrade_concierge.agent  # noqa: F401
import app.agents.loyalty_tier.agent  # noqa: F401
import app.agents.referral_concierge.agent  # noqa: F401
import app.agents.family_lifecycle.agent  # noqa: F401
import app.agents.carbon_coach.agent  # noqa: F401

# Phase I — Concierge Plus
import app.agents.concierge_plus.agent  # noqa: F401
