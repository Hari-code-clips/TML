"""ElevenLabs TTS provider — premium voice synthesis via backend proxy.

Returns audio/mpeg bytes for the given text. Caches responses by
sha256(text+voice_id) for 5 minutes so repeated requests (e.g. demo
re-starts) don't burn quota.

Raises:
    ProviderUnavailable: when the API key is missing or an HTTP error occurs.
    ProviderRateLimited: when ElevenLabs returns HTTP 429.
"""

from __future__ import annotations

import hashlib
import time
from typing import cast

import httpx

from app.config import settings
from app.providers.exceptions import ProviderRateLimited, ProviderUnavailable

# ---------------------------------------------------------------------------
# In-memory TTL cache
# ---------------------------------------------------------------------------

_CACHE: dict[str, tuple[bytes, float]] = {}  # key -> (audio_bytes, expires_at)
_CACHE_TTL_S = 300  # 5 minutes


def _cache_key(text: str, voice_id: str) -> str:
    raw = (text + voice_id).encode("utf-8")
    return hashlib.sha256(raw).hexdigest()


def _cache_get(key: str) -> bytes | None:
    entry = _CACHE.get(key)
    if entry is None:
        return None
    audio_bytes, expires_at = entry
    if time.monotonic() > expires_at:
        del _CACHE[key]
        return None
    return audio_bytes


def _cache_set(key: str, audio_bytes: bytes) -> None:
    _CACHE[key] = (audio_bytes, time.monotonic() + _CACHE_TTL_S)


# ---------------------------------------------------------------------------
# Main synthesis function
# ---------------------------------------------------------------------------

ELEVENLABS_API_BASE = "https://api.elevenlabs.io/v1/text-to-speech"
_DEFAULT_MODEL = "eleven_turbo_v2_5"
_VOICE_SETTINGS = {
    "stability": 0.45,
    "similarity_boost": 0.75,
    "style": 0.2,
}


async def synthesize(text: str, voice_id: str | None = None) -> bytes:
    """Return audio/mpeg bytes for the given text.

    Uses the ElevenLabs turbo v2.5 model with Rachel voice by default.
    Results are cached by sha256(text+voice_id) for 5 minutes.

    Args:
        text: The text to synthesize. Should be ≤1000 chars (caller enforces).
        voice_id: Override the default voice. Falls back to
                  settings.elevenlabs_voice_id if None.

    Raises:
        ProviderUnavailable: key missing, HTTP error, or network failure.
        ProviderRateLimited: ElevenLabs returned HTTP 429.
    """
    api_key = settings.elevenlabs_api_key
    if not api_key:
        raise ProviderUnavailable("ElevenLabs API key is not configured.")

    effective_voice_id = voice_id or settings.elevenlabs_voice_id

    key = _cache_key(text, effective_voice_id)
    cached = _cache_get(key)
    if cached is not None:
        return cached

    url = (
        f"{ELEVENLABS_API_BASE}/{effective_voice_id}"
        "?optimize_streaming_latency=2"
        "&output_format=mp3_44100_128"
    )

    payload = {
        "text": text,
        "model_id": _DEFAULT_MODEL,
        "voice_settings": _VOICE_SETTINGS,
    }

    headers = {
        "xi-api-key": api_key,
        "Content-Type": "application/json",
        "Accept": "audio/mpeg",
    }

    try:
        # 60s timeout — Turbo v2.5 takes 8–20s for paragraph-length text.
        # Anything shorter cliffs into a browser-TTS fallback.
        async with httpx.AsyncClient(timeout=60.0) as client:
            response = await client.post(url, json=payload, headers=headers)
    except httpx.TimeoutException as exc:
        raise ProviderUnavailable(f"ElevenLabs request timed out: {exc}") from exc
    except httpx.RequestError as exc:
        raise ProviderUnavailable(f"ElevenLabs network error: {exc}") from exc

    if response.status_code == 429:
        raise ProviderRateLimited("ElevenLabs quota exhausted (HTTP 429).")

    if response.status_code != 200:
        raise ProviderUnavailable(
            f"ElevenLabs returned HTTP {response.status_code}: {response.text[:200]}"
        )

    audio_bytes = cast(bytes, response.content)
    _cache_set(key, audio_bytes)
    return audio_bytes
