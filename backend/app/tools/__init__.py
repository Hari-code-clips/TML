"""Tool package — importing this module ensures all tool modules are loaded
and their register_tool() side effects have run before any agent uses the registry.
"""

# Sales tools must be imported first; other agent tool modules will be added here
# in subsequent milestones (finance_tools, ev_tools, subscription_tools, …).
from app.tools import sales_tools as sales_tools  # noqa: F401
from app.tools import shared_tools as shared_tools  # noqa: F401

__all__ = ["sales_tools", "shared_tools"]
