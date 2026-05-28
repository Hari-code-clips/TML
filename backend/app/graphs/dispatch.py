"""Parallel dispatch node — runs active sub-agents concurrently with timeouts."""

from __future__ import annotations

import asyncio
import time

from app.audit import logger as audit
from app.graphs.state import ConciergeState, SubAgentOutput


async def run_parallel_dispatch(state: ConciergeState) -> dict:
    """Dispatch node: runs all active sub-agents concurrently."""
    from app.agents.registry import SUB_AGENT_REGISTRY

    active: list[str] = state.get("active_sub_agents", [])
    session_id = state.get("session_id")
    turn_id = state.get("turn_id")

    if not active:
        return {"sub_agent_outputs": {}}

    async def invoke_with_timeout(name: str) -> tuple[str, SubAgentOutput]:
        agent = SUB_AGENT_REGISTRY.get(name)

        if agent is None:
            return name, SubAgentOutput(
                summary=f"{name} agent is not yet implemented.",
                structured={},
                partial=True,
            )

        await audit.log(
            "subagent.invoke",
            session_id=session_id,
            turn_id=turn_id,
            agent=name,
        )

        t0 = time.monotonic()
        try:
            result = await asyncio.wait_for(agent.invoke(state), timeout=8.0)
            latency_ms = int((time.monotonic() - t0) * 1000)
            await audit.log(
                "subagent.complete",
                session_id=session_id,
                turn_id=turn_id,
                agent=name,
                latency_ms=latency_ms,
            )
            return name, result
        except asyncio.TimeoutError:
            latency_ms = int((time.monotonic() - t0) * 1000)
            await audit.log(
                "subagent.complete",
                session_id=session_id,
                turn_id=turn_id,
                agent=name,
                latency_ms=latency_ms,
                payload={"partial": True, "reason": "timeout"},
            )
            return name, SubAgentOutput(
                summary=f"{name} timed out",
                structured={},
                partial=True,
            )
        except Exception as exc:
            latency_ms = int((time.monotonic() - t0) * 1000)
            await audit.log(
                "subagent.complete",
                session_id=session_id,
                turn_id=turn_id,
                agent=name,
                latency_ms=latency_ms,
                payload={"partial": True, "error": str(exc)},
            )
            return name, SubAgentOutput(
                summary=f"{name} errored: {exc}",
                structured={"error": str(exc)},
                partial=True,
            )

    results = await asyncio.gather(*[invoke_with_timeout(n) for n in active])

    return {
        "sub_agent_outputs": {name: out.model_dump() for name, out in results},
    }
