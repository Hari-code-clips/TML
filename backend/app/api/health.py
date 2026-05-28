"""Health-check routes: /api/health and /api/health/providers."""

from datetime import datetime, timezone

from fastapi import APIRouter

from app.config import settings

router = APIRouter()


@router.get("/health")
async def health() -> dict:
    """Liveness probe — always returns 200 with current UTC time."""
    return {"status": "ok", "time": datetime.now(timezone.utc).isoformat()}


@router.get("/health/providers")
async def health_providers() -> dict:
    """Return reachability status for each LLM provider.

    When PROVIDER_USE_MOCKS=true every provider is treated as reachable.
    When false, a key-present check is used (no live API call).
    """
    if settings.provider_use_mocks:
        return {
            "gemini": True,
            "openai": True,
            "gemini_image": True,
            "mocks_enabled": True,
        }

    return {
        "gemini": bool(settings.gemini_api_key),
        "openai": bool(settings.openai_api_key),
        "gemini_image": bool(settings.gemini_api_key),
        "mocks_enabled": False,
    }
