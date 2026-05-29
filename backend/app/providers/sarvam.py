"""Sarvam TTS provider — Indian-language voices via api.sarvam.ai.

Returns audio/mpeg-compatible bytes for the given text. Sarvam responds
with base64-encoded WAV inside a JSON envelope; we decode and return
the raw audio bytes. Frontend plays them via `new Audio(blob)` which
handles both WAV and MP3 transparently.

Cached by sha256(text+voice+language) for 5 minutes so demo restarts
don't burn quota.

Raises:
    ProviderUnavailable: missing key, network error, or non-200 response.
    ProviderRateLimited: when Sarvam returns HTTP 429.
"""

from __future__ import annotations

import base64
import hashlib
import time
from typing import cast

import httpx

from app.config import settings
from app.providers.exceptions import ProviderRateLimited, ProviderUnavailable

SARVAM_TTS_URL = "https://api.sarvam.ai/text-to-speech"

_CACHE: dict[str, tuple[bytes, float]] = {}
_CACHE_TTL_S = 300


def _cache_key(text: str, voice: str, language: str) -> str:
    raw = f"{text}|{voice}|{language}".encode("utf-8")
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


async def synthesize(
    text: str,
    voice: str | None = None,
    language: str | None = None,
) -> bytes:
    """Return WAV audio bytes for `text` using Sarvam's bulbul:v2 model.

    Args:
        text: Plaintext (≤4500 chars, caller enforces).
        voice: Sarvam speaker name. Defaults to settings.sarvam_voice
               (anushka — Indian-English female).
        language: BCP-47 target language code. Defaults to "en-IN".

    Raises:
        ProviderUnavailable: missing key or HTTP / network failure.
        ProviderRateLimited: HTTP 429.
    """
    api_key = settings.sarvam_api_key
    if not api_key:
        raise ProviderUnavailable("Sarvam API key is not configured.")

    effective_voice = voice or settings.sarvam_voice
    effective_language = language or settings.sarvam_language

    key = _cache_key(text, effective_voice, effective_language)
    cached = _cache_get(key)
    if cached is not None:
        return cached

    payload = {
        "text": text,
        "target_language_code": effective_language,
        "speaker": effective_voice,
        "model": settings.sarvam_model,
        "pitch": 0.0,
        "pace": 1.0,
        "loudness": 1.0,
        "speech_sample_rate": 22050,
        "enable_preprocessing": True,
    }

    headers = {
        "api-subscription-key": api_key,
        "Content-Type": "application/json",
    }

    try:
        async with httpx.AsyncClient(timeout=60.0) as client:
            response = await client.post(SARVAM_TTS_URL, json=payload, headers=headers)
    except httpx.TimeoutException as exc:
        raise ProviderUnavailable(f"Sarvam request timed out: {exc}") from exc
    except httpx.RequestError as exc:
        raise ProviderUnavailable(f"Sarvam network error: {exc}") from exc

    if response.status_code == 429:
        raise ProviderRateLimited("Sarvam quota exhausted (HTTP 429).")

    if response.status_code != 200:
        raise ProviderUnavailable(
            f"Sarvam returned HTTP {response.status_code}: {response.text[:200]}"
        )

    try:
        body = response.json()
    except ValueError as exc:
        raise ProviderUnavailable(f"Sarvam response was not JSON: {exc}") from exc

    # Sarvam returns base64-encoded WAV in either `audios` (list) or `audio`.
    audio_b64: str | None = None
    if isinstance(body, dict):
        if "audios" in body and isinstance(body["audios"], list) and body["audios"]:
            audio_b64 = body["audios"][0]
        elif "audio" in body and isinstance(body["audio"], str):
            audio_b64 = body["audio"]
    if not audio_b64:
        raise ProviderUnavailable(
            f"Sarvam response missing audio: {str(body)[:200]}"
        )

    try:
        audio_bytes = cast(bytes, base64.b64decode(audio_b64))
    except (ValueError, TypeError) as exc:
        raise ProviderUnavailable(f"Sarvam returned invalid base64: {exc}") from exc

    _cache_set(key, audio_bytes)
    return audio_bytes
