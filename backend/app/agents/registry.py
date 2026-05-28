"""Sub-agent registry — populated at import time by each agent module.

Phase H addition: metadata catalog for the /agents listing endpoint.
Each agent registers metadata alongside the agent instance.
"""

from __future__ import annotations

from typing import TYPE_CHECKING

if TYPE_CHECKING:
    from app.agents.base import BaseSubAgent

# Maps agent name → BaseSubAgent instance
SUB_AGENT_REGISTRY: dict[str, "BaseSubAgent"] = {}

# Maps agent name → display metadata dict (Phase H)
SUB_AGENT_CATALOG: dict[str, dict] = {}


def register_sub_agent(
    name: str,
    agent: "BaseSubAgent",
    metadata: dict | None = None,
) -> None:
    """Register a sub-agent. Idempotent (re-registration is silently accepted).

    Args:
        name: The agent's canonical name (matches INTENT_TO_AGENTS keys).
        agent: The BaseSubAgent instance.
        metadata: Optional display metadata for /api/agents listing:
            display_name, charter, lifecycle_stage, icon, tools (list[str])
    """
    SUB_AGENT_REGISTRY[name] = agent
    if metadata is not None:
        # Merge in the tools list from the agent itself if not provided
        if "tools" not in metadata:
            metadata = {**metadata, "tools": list(agent.tools)}
        SUB_AGENT_CATALOG[name] = {"name": name, **metadata}
