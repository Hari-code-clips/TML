"""Voice synthesis endpoint — backend proxy to ElevenLabs TTS.

POST /api/voice/synthesize
- Request: {text: str (max 1000 chars), voice_id?: str}
- Response: audio/mpeg bytes with Cache-Control header
- Rate-limited: 30/min per client IP (JWT-aware via slowapi)
- Returns 503 JSON with {fallback: "browser"} when ElevenLabs unavailable
"""

from __future__ import annotations

import re

from fastapi import APIRouter, Request
from fastapi.responses import JSONResponse, Response
from pydantic import BaseModel, Field, field_validator
from slowapi import Limiter
from slowapi.util import get_remote_address

from app.providers.exceptions import ProviderRateLimited, ProviderUnavailable
from app.providers.elevenlabs import synthesize
from app.config import settings

router = APIRouter(prefix="/voice", tags=["voice"])

limiter = Limiter(key_func=get_remote_address)

_CONTROL_CHARS = re.compile(r"[\x00-\x08\x0b\x0c\x0e-\x1f\x7f]")
_HTML_TAGS = re.compile(r"<[^>]+>")


def _sanitize(text: str) -> str:
    text = _HTML_TAGS.sub("", text)
    text = _CONTROL_CHARS.sub("", text)
    return text.strip()


class SynthesizeRequest(BaseModel):
    text: str = Field(..., max_length=1000, min_length=1)
    voice_id: str | None = None

    @field_validator("text")
    @classmethod
    def sanitize_text(cls, v: str) -> str:
        return _sanitize(v)


@router.post("/synthesize")
@limiter.limit("30/minute")
async def synthesize_speech(
    request: Request,
    payload: SynthesizeRequest,
) -> Response:
    """Proxy TTS request to ElevenLabs and stream audio/mpeg back to caller.

    Falls back gracefully:
    - No API key configured  → 503 {fallback: "browser"}
    - ElevenLabs quota hit   → 503 {fallback: "browser"}
    - Any other error        → 503 {fallback: "browser"}
    """
    if not settings.elevenlabs_api_key:
        return JSONResponse(
            status_code=503,
            content={"fallback": "browser", "reason": "tts_not_configured"},
        )

    try:
        audio_bytes = await synthesize(payload.text, payload.voice_id)
    except ProviderRateLimited:
        return JSONResponse(
            status_code=503,
            content={"fallback": "browser", "reason": "tts_quota_exceeded"},
        )
    except ProviderUnavailable:
        return JSONResponse(
            status_code=503,
            content={"fallback": "browser", "reason": "tts_unavailable"},
        )

    return Response(
        content=audio_bytes,
        media_type="audio/mpeg",
        headers={
            "Cache-Control": "private, max-age=300",
            "X-Voice-Provider": "elevenlabs",
        },
    )
