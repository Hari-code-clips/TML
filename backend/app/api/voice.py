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
from app.providers.elevenlabs import synthesize as synthesize_elevenlabs
from app.providers.sarvam import synthesize as synthesize_sarvam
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
    # ElevenLabs Turbo v2.5 handles ~5000 chars per call cleanly. A 1000-char
    # cap rejected most full Synthesizer replies, forcing a browser-TTS
    # fallback (different voice + macOS truncation around ~300 chars). Raise
    # to 4500 to match the upstream sweet spot and keep one sentence of
    # safety margin for the frontend chunker.
    text: str = Field(..., max_length=4500, min_length=1)
    voice_id: str | None = None
    # Optional BCP-47 language code passed straight to Sarvam's
    # target_language_code. When set, the Indian-language voice can
    # actually speak Hindi/Tamil/Telugu/etc. ElevenLabs ignores it.
    language: str | None = Field(default=None, max_length=10)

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
    """Proxy TTS request to Sarvam (primary, Indian voices) and stream audio
    back to caller. Falls through to ElevenLabs if Sarvam errors, and to
    a 503 fallback hint if neither provider is reachable.

    Priority:
      1. Sarvam (Indian-English / Indic, primary)
      2. ElevenLabs (English fallback)
      3. 503 {fallback: "browser"}
    """
    # --- Sarvam (primary) ---------------------------------------------------
    if settings.sarvam_api_key:
        try:
            audio_bytes = await synthesize_sarvam(
                payload.text,
                payload.voice_id,
                payload.language,
            )
            return Response(
                content=audio_bytes,
                # Sarvam returns WAV; the browser <audio> tag accepts either.
                media_type="audio/wav",
                headers={
                    "Cache-Control": "private, max-age=300",
                    "X-Voice-Provider": "sarvam",
                    "X-Voice-Language": payload.language or settings.sarvam_language,
                },
            )
        except ProviderRateLimited:
            # Fall through to ElevenLabs.
            pass
        except ProviderUnavailable:
            # Fall through to ElevenLabs.
            pass

    # --- ElevenLabs (fallback) ---------------------------------------------
    if settings.elevenlabs_api_key:
        try:
            audio_bytes = await synthesize_elevenlabs(payload.text, payload.voice_id)
            return Response(
                content=audio_bytes,
                media_type="audio/mpeg",
                headers={
                    "Cache-Control": "private, max-age=300",
                    "X-Voice-Provider": "elevenlabs",
                },
            )
        except ProviderRateLimited:
            return JSONResponse(
                status_code=503,
                content={"fallback": "browser", "reason": "tts_quota_exceeded"},
            )
        except ProviderUnavailable:
            pass

    return JSONResponse(
        status_code=503,
        content={"fallback": "browser", "reason": "tts_unavailable"},
    )
