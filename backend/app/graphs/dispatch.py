"""Parallel dispatch node — runs active sub-agents concurrently with timeouts.

Phase H addition: after each agent completes, thinking bullets are stored in
the SubAgentOutput. The SSE layer in turns.py emits agent.thinking events
by reading them from the sub_agent_outputs dict.
"""

from __future__ import annotations

import asyncio
import time

from app.audit import logger as audit
from app.graphs.state import ConciergeState, SubAgentOutput
from app.outcomes.recorder import record_outcome


async def run_parallel_dispatch(state: ConciergeState) -> dict:
    """Dispatch node: runs all active sub-agents concurrently."""
    from app.agents.registry import SUB_AGENT_REGISTRY

    active: list[str] = state.get("active_sub_agents", [])
    session_id = state.get("session_id")
    turn_id = state.get("turn_id")
    customer_id = state.get("customer_id")
    extracted_intents: list[dict] = state.get("extracted_intents", [])

    if not active:
        return {"sub_agent_outputs": {}}

    # Resolve the primary intent name for outcome capture
    def _primary_intent() -> str:
        for intent in extracted_intents:
            if intent.get("primary"):
                return intent.get("name", "unknown")
        return extracted_intents[0].get("name", "unknown") if extracted_intents else "unknown"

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

        intent_name = _primary_intent()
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
            # Record resolved outcome for successful (non-partial) sub-agent completion
            if not result.partial:
                await record_outcome(
                    customer_id=customer_id,
                    session_id=session_id,
                    turn_id=turn_id,
                    agent=name,
                    intent=intent_name,
                    action=f"{name}.complete",
                    outcome_type="resolved",
                    outcome_value=1.0,
                    meta={"latency_ms": latency_ms},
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
            # Record failed outcome on timeout
            await record_outcome(
                customer_id=customer_id,
                session_id=session_id,
                turn_id=turn_id,
                agent=name,
                intent=intent_name,
                action=f"{name}.timeout",
                outcome_type="resolved",
                outcome_value=0.0,
                meta={"reason": "timeout", "latency_ms": latency_ms},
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
            # Record failed outcome on error
            await record_outcome(
                customer_id=customer_id,
                session_id=session_id,
                turn_id=turn_id,
                agent=name,
                intent=intent_name,
                action=f"{name}.error",
                outcome_type="resolved",
                outcome_value=0.0,
                meta={"error": str(exc), "latency_ms": latency_ms},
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
