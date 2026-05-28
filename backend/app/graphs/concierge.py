"""Concierge LangGraph graph.

Three nodes: intent_router → dispatch → synthesizer → END.
This structure is authoritative and must not be changed.
"""

from __future__ import annotations

import logging

import structlog
from langgraph.graph import StateGraph, END

from app.agents.intent_router import run_intent_router
from app.graphs.dispatch import run_parallel_dispatch
from app.agents.synthesizer import run_synthesizer
from app.graphs.state import ConciergeState

log = structlog.get_logger(__name__)

# Module-level singleton (None until get_or_build_graph() is called)
_graph = None


def build_concierge_graph(checkpointer=None):
    """Build and compile the Concierge LangGraph graph.

    DO NOT change the node structure. Contract:
      START → intent_router → dispatch → synthesizer → END
    """
    graph = StateGraph(ConciergeState)

    graph.add_node("intent_router", run_intent_router)
    graph.add_node("dispatch", run_parallel_dispatch)
    graph.add_node("synthesizer", run_synthesizer)

    graph.set_entry_point("intent_router")
    graph.add_edge("intent_router", "dispatch")
    graph.add_edge("dispatch", "synthesizer")
    graph.add_edge("synthesizer", END)

    return graph.compile(checkpointer=checkpointer)


async def get_or_build_graph():
    """Return the compiled graph singleton, building it on first call."""
    global _graph
    if _graph is not None:
        return _graph

    from app.config import settings

    checkpointer = None

    if not settings.provider_use_mocks:
        try:
            from langgraph.checkpoint.postgres.aio import AsyncPostgresSaver

            async with AsyncPostgresSaver.from_conn_string(
                settings.langgraph_checkpoint_pg_url
            ) as saver:
                await saver.setup()
                _graph = build_concierge_graph(checkpointer=saver)
                log.info("concierge_graph_built_with_postgres_checkpointer")
                return _graph
        except Exception as exc:
            log.warning(
                "postgres_checkpointer_failed",
                error=str(exc),
                fallback="in_memory",
            )

    _graph = build_concierge_graph(checkpointer=None)
    log.info("concierge_graph_built_no_checkpointer")
    return _graph
