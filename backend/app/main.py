"""FastAPI application entry point — CORS, security, lifespan, and route mounting."""

import logging
from contextlib import asynccontextmanager

import structlog
from fastapi import FastAPI, Request
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import JSONResponse
from slowapi import Limiter, _rate_limit_exceeded_handler
from slowapi.errors import RateLimitExceeded
from slowapi.middleware import SlowAPIMiddleware
from slowapi.util import get_remote_address
from sqlalchemy import text

from app.api.health import router as health_router
from app.api.smoke import router as smoke_router
from app.api.sessions import router as sessions_router
from app.api.turns import router as turns_router
from app.api.confirm import router as confirm_router
from app.api.admin import router as admin_router
from app.api.visualize import router as visualize_router
from app.api.auth import router as auth_router
from app.api.catalog import router as catalog_router
from app.api.voice import router as voice_router
from app.api.agents import router as agents_router
from app.api.plus import router as plus_router
from app.config import settings
from app.db.session import engine
from app.middleware.security import SecurityHeadersMiddleware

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

# ---------------------------------------------------------------------------
# Rate limiter setup
# ---------------------------------------------------------------------------

limiter = Limiter(key_func=get_remote_address, default_limits=["60/minute"])


@asynccontextmanager
async def lifespan(app: FastAPI):
    """Startup: verify DB connectivity, build graph, start scheduler + profile agent."""
    log.info(
        "startup",
        provider_primary=settings.provider_primary,
        provider_fallback=settings.provider_fallback,
        mocks=settings.provider_use_mocks,
        environment=settings.environment,
    )

    # Warn loudly if using dev JWT secret
    if settings.auth_jwt_secret == "dev-secret-do-not-use-in-production-change-me-now":
        log.warning(
            "jwt.dev_secret_in_use",
            msg="AUTH_JWT_SECRET is not set. Using insecure dev default. "
                "Set AUTH_JWT_SECRET in production.",
        )
    if settings.environment == "production" and settings.auth_jwt_secret == "dev-secret-do-not-use-in-production-change-me-now":
        raise RuntimeError(
            "AUTH_JWT_SECRET must be set in production. "
            "Set the AUTH_JWT_SECRET environment variable."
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
    # Remove default "Server" header exposure
    server_header=False,
)

# ---------------------------------------------------------------------------
# Rate limiter state
# ---------------------------------------------------------------------------

app.state.limiter = limiter
app.add_exception_handler(RateLimitExceeded, _rate_limit_exceeded_handler)

# ---------------------------------------------------------------------------
# Middleware — order matters: outermost first
# ---------------------------------------------------------------------------

# Security headers (outermost — wraps everything)
app.add_middleware(SecurityHeadersMiddleware)

# Strict CORS — reads CORS_ORIGINS from env
_cors_origins = [o.strip() for o in settings.cors_origins.split(",") if o.strip()]

app.add_middleware(
    CORSMiddleware,
    allow_origins=_cors_origins,
    allow_credentials=True,
    allow_methods=["GET", "POST", "DELETE", "OPTIONS"],
    allow_headers=["Content-Type", "Authorization", "X-CSRF-Token"],
    expose_headers=["X-Voice-Provider", "X-Voice-Language"],
)

# Rate limiter middleware
app.add_middleware(SlowAPIMiddleware)

# ---------------------------------------------------------------------------
# Routers
# ---------------------------------------------------------------------------

app.include_router(health_router, prefix="/api")
app.include_router(smoke_router, prefix="/api")
app.include_router(auth_router, prefix="/api")
app.include_router(catalog_router, prefix="/api")
app.include_router(sessions_router, prefix="/api")
app.include_router(turns_router, prefix="/api")
app.include_router(confirm_router, prefix="/api")
app.include_router(admin_router, prefix="/api")
app.include_router(visualize_router)
app.include_router(voice_router, prefix="/api")
app.include_router(agents_router, prefix="/api")
app.include_router(plus_router, prefix="/api")
