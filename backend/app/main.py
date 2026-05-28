"""FastAPI application entry point — CORS, lifespan, and route mounting."""

import logging
from contextlib import asynccontextmanager

import structlog
from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware
from sqlalchemy import text

from app.api.health import router as health_router
from app.api.smoke import router as smoke_router
from app.config import settings
from app.db.session import engine

structlog.configure(
    wrapper_class=structlog.make_filtering_bound_logger(
        getattr(logging, settings.log_level.upper(), logging.INFO)
    ),
)

log = structlog.get_logger(__name__)


@asynccontextmanager
async def lifespan(app: FastAPI):
    """Startup: verify DB connectivity and log configured providers."""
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

    yield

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
