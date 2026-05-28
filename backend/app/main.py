"""FastAPI application entry point — CORS, lifespan, and route mounting."""

import logging
from contextlib import asynccontextmanager

import structlog
from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware
from sqlalchemy import text

from app.api.health import router as health_router
from app.api.smoke import router as smoke_router
from app.api.sessions import router as sessions_router
from app.api.turns import router as turns_router
from app.api.confirm import router as confirm_router
from app.api.admin import router as admin_router
from app.api.visualize import router as visualize_router
from app.config import settings
from app.db.session import engine

# Trigger tool registrations at import time (Phase D included)
import app.tools  # noqa: F401

# Trigger sub-agent registration at import time (all phases)
import app.agents  # noqa: F401

structlog.configure(
    wrapper_class=structlog.make_filtering_bound_logger(
        getattr(logging, settings.log_level.upper(), logging.INFO)
    ),
)

log = structlog.get_logger(__name__)


@asynccontextmanager
async def lifespan(app: FastAPI):
    """Startup: verify DB connectivity, build graph, start scheduler + profile agent."""
    log.info(
        "startup",
        provider_primary=settings.provider_primary,
        provider_fallback=settings.provider_fallback,
        mocks=settings.provider_use_mocks,
    )
    try:
        async with engine.connect() as conn:
            await conn.execute(text("SELECT 1"))
        log.info("db_ping_ok")
    except Exception as exc:
        log.warning("db_ping_failed", error=str(exc))

    # Build the LangGraph singleton on startup
    try:
        from app.graphs.concierge import get_or_build_graph
        await get_or_build_graph()
        log.info("concierge_graph_ready")
    except Exception as exc:
        log.warning("concierge_graph_build_failed", error=str(exc))

    # Phase C — Start APScheduler (proactive agents + supervisor + policy tuner)
    _scheduler = None
    try:
        from app.scheduler import build_scheduler
        _scheduler = build_scheduler()
        _scheduler.start()
        log.info("scheduler_started", jobs=len(_scheduler.get_jobs()))
    except Exception as exc:
        log.warning("scheduler_start_failed", error=str(exc))

    # Phase C — Start Customer Profile Agent background listener
    _profile_task = None
    try:
        from app.agents.customer_profile_agent import start_profile_agent
        _profile_task = start_profile_agent()
        log.info("customer_profile_agent_started")
    except Exception as exc:
        log.warning("customer_profile_agent_start_failed", error=str(exc))

    yield

    # Phase C — Shutdown scheduler cleanly
    if _scheduler is not None:
        try:
            _scheduler.shutdown(wait=False)
            log.info("scheduler_stopped")
        except Exception as exc:
            log.warning("scheduler_stop_failed", error=str(exc))

    # Phase C — Cancel Customer Profile Agent task
    if _profile_task is not None:
        try:
            from app.agents.customer_profile_agent import stop_profile_agent
            stop_profile_agent()
        except Exception:
            pass

    await engine.dispose()
    log.info("shutdown")


app = FastAPI(
    title="Tata Motors Sales Concierge",
    version="0.1.0",
    lifespan=lifespan,
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=[settings.frontend_url],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

app.include_router(health_router, prefix="/api")
app.include_router(smoke_router, prefix="/api")
app.include_router(sessions_router, prefix="/api")
app.include_router(turns_router, prefix="/api")
app.include_router(confirm_router, prefix="/api")
app.include_router(admin_router, prefix="/api")
app.include_router(visualize_router)
