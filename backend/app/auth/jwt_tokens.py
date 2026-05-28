"""JWT encode / decode — HS256, 60-min access tokens, 7-day refresh tokens.

Env var required:
  AUTH_JWT_SECRET   — HS256 signing key.  Falls back to a dev-only value with
                      a loud WARNING.  In production (settings.environment ==
                      'production') the app refuses to start without it.
"""

from __future__ import annotations

import uuid
from datetime import datetime, timedelta, timezone
from typing import Any

import jwt
import structlog

from app.config import settings

_log = structlog.get_logger(__name__)

ACCESS_TTL_MINUTES: int = 60
REFRESH_TTL_DAYS: int = 7
ISSUER: str = "tata-concierge"

_DEV_SECRET: str = "dev-secret-do-not-use-in-production-change-me-now"


def _get_secret() -> str:
    secret = settings.auth_jwt_secret
    if not secret or secret == _DEV_SECRET:
        _log.warning(
            "jwt.using_dev_secret",
            msg="AUTH_JWT_SECRET is unset — using insecure dev default. "
                "Set AUTH_JWT_SECRET in production.",
        )
        return _DEV_SECRET
    return secret


def encode_access_token(customer_id: str, role: str = "customer") -> str:
    """Encode a 60-minute access JWT."""
    now = datetime.now(timezone.utc)
    payload: dict[str, Any] = {
        "sub": customer_id,
        "role": role,
        "iss": ISSUER,
        "iat": now,
        "exp": now + timedelta(minutes=ACCESS_TTL_MINUTES),
        "jti": str(uuid.uuid4()),
    }
    return jwt.encode(payload, _get_secret(), algorithm="HS256")


def encode_refresh_token(jti: str, customer_id: str) -> str:
    """Encode a 7-day refresh JWT with the given jti (stored in DB)."""
    now = datetime.now(timezone.utc)
    payload: dict[str, Any] = {
        "sub": customer_id,
        "jti": jti,
        "iss": ISSUER,
        "iat": now,
        "exp": now + timedelta(days=REFRESH_TTL_DAYS),
        "type": "refresh",
    }
    return jwt.encode(payload, _get_secret(), algorithm="HS256")


def decode_token(token: str) -> dict[str, Any]:
    """Decode and validate a JWT.  Raises jwt.PyJWTError variants on failure."""
    return jwt.decode(
        token,
        _get_secret(),
        algorithms=["HS256"],
        options={"require": ["exp", "iat", "iss", "sub"]},
        issuer=ISSUER,
    )
