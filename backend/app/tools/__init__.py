"""Tool package — importing this module ensures all tool modules are loaded
and their register_tool() side effects have run before any agent uses the registry.
"""

# Sales tools (M1-M4)
from app.tools import sales_tools as sales_tools  # noqa: F401
from app.tools import shared_tools as shared_tools  # noqa: F401

# Phase B tools
from app.tools import finance_tools as finance_tools  # noqa: F401
from app.tools import ev_tools as ev_tools  # noqa: F401
from app.tools import subscription_tools as subscription_tools  # noqa: F401
from app.tools import service_tools as service_tools  # noqa: F401
from app.tools import documents_tools as documents_tools  # noqa: F401
from app.tools import roadside_tools as roadside_tools  # noqa: F401
from app.tools import lifestyle_tools as lifestyle_tools  # noqa: F401

# Phase D tools
from app.tools import phase_d_tools as phase_d_tools  # noqa: F401

# Phase I tools
from app.tools import concierge_plus_tools as concierge_plus_tools  # noqa: F401

__all__ = [
    "sales_tools",
    "shared_tools",
    "finance_tools",
    "ev_tools",
    "subscription_tools",
    "service_tools",
    "documents_tools",
    "roadside_tools",
    "lifestyle_tools",
    "phase_d_tools",
    "concierge_plus_tools",
]
