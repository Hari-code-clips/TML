"""Sub-agent registry — populated at import time by each agent module."""

from __future__ import annotations

from typing import TYPE_CHECKING

if TYPE_CHECKING:
    from app.agents.base import BaseSubAgent

# Maps agent name → BaseSubAgent instance
SUB_AGENT_REGISTRY: dict[str, "BaseSubAgent"] = {}


def register_sub_agent(name: str, agent: "BaseSubAgent") -> None:
    """Register a sub-agent. Idempotent (re-registration is silently accepted)."""
    SUB_AGENT_REGISTRY[name] = agent
