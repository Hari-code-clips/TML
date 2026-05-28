"""Pytest configuration — forces PROVIDER_USE_MOCKS=true before any app imports.

The .env file at the repo root may set PROVIDER_USE_MOCKS=false for production
runs against real Gemini/OpenAI. Tests MUST be hermetic and never hit the
network, so we override here before pydantic-settings is allowed to load the
.env value.
"""

from __future__ import annotations

import os

# Override BEFORE app.config.Settings() reads .env. pydantic-settings gives
# environment variables precedence over the .env file value.
os.environ["PROVIDER_USE_MOCKS"] = "true"
os.environ["PROVIDER_FALLBACK_KILLSWITCH"] = "false"


def pytest_configure(config):  # noqa: D401
    """Belt-and-suspenders: patch the cached settings singleton too."""
    try:
        from app.config import settings
        settings.provider_use_mocks = True
        settings.provider_fallback_killswitch = False
    except Exception:
        # app may not yet be importable in some early collection paths
        pass
