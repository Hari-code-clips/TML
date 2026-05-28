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
