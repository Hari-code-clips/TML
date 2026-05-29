"""OpenAI-backed BCP-47 language detector.

The Concierge supports a fixed set of Indic + English locales (see
`synthesizer._LANGUAGE_NAME`). When the user types in a language the
picker isn't set to, we run their message through a thin OpenAI call,
get back a BCP-47 code from our allowed list, and override `state.locale`
so the Synthesizer prompt + Sarvam TTS both switch to the detected
language for this turn.

Why OpenAI and not Gemini: a separate model means detection is
independent of whatever else is happening on the LangGraph thread, the
prompt is tiny (≈30 tokens out, 1 token in), and the user explicitly
asked for OpenAI here.

Cached by sha256(text) for 1 hour so repeated turns don't burn quota.
"""

from __future__ import annotations

import asyncio
import hashlib
import time
from typing import Awaitable, Callable

import structlog

from app.config import settings

_log = structlog.get_logger(__name__)


# ---------------------------------------------------------------------------
# Allowed locales — MUST stay in sync with synthesizer._LANGUAGE_NAME.
# ---------------------------------------------------------------------------

SUPPORTED_LOCALES: tuple[str, ...] = (
    "en-IN", "hi-IN", "ta-IN", "te-IN", "mr-IN",
    "bn-IN", "kn-IN", "ml-IN", "gu-IN", "pa-IN",
)
_FALLBACK_LOCALE = "en-IN"
_MODEL = "gpt-4o-mini"  # fast, cheap, accurate enough for the 10-way classifier

# Cache: text-hash -> (locale, expires_at_monotonic)
_CACHE: dict[str, tuple[str, float]] = {}
_CACHE_TTL_S = 3600.0
_CACHE_MAX = 1024


def _cache_key(text: str) -> str:
    return hashlib.sha256(text.encode("utf-8")).hexdigest()


def _cache_get(key: str) -> str | None:
    entry = _CACHE.get(key)
    if entry is None:
        return None
    locale, expires_at = entry
    if time.monotonic() > expires_at:
        _CACHE.pop(key, None)
        return None
    return locale


def _cache_set(key: str, locale: str) -> None:
    if len(_CACHE) >= _CACHE_MAX:
        for k in list(_CACHE.keys())[: max(1, _CACHE_MAX // 20)]:
            _CACHE.pop(k, None)
    _CACHE[key] = (locale, time.monotonic() + _CACHE_TTL_S)


# ---------------------------------------------------------------------------
# Heuristic short-circuit — Unicode block sniff.
#
# If the input contains characters from a specific Indic script's Unicode
# block, we can pick the locale without spending a single OpenAI token.
# Falls back to the OpenAI call when the script is Latin (ambiguous —
# could be English, romanised Hindi/Tamil, etc.).
# ---------------------------------------------------------------------------

_SCRIPT_RANGES: list[tuple[range, str]] = [
    (range(0x0900, 0x097F + 1), "hi-IN"),   # Devanagari (Hindi, Marathi share)
    (range(0x0B80, 0x0BFF + 1), "ta-IN"),   # Tamil
    (range(0x0C00, 0x0C7F + 1), "te-IN"),   # Telugu
    (range(0x0980, 0x09FF + 1), "bn-IN"),   # Bengali
    (range(0x0C80, 0x0CFF + 1), "kn-IN"),   # Kannada
    (range(0x0D00, 0x0D7F + 1), "ml-IN"),   # Malayalam
    (range(0x0A80, 0x0AFF + 1), "gu-IN"),   # Gujarati
    (range(0x0A00, 0x0A7F + 1), "pa-IN"),   # Gurmukhi (Punjabi)
]


def _script_sniff(text: str) -> str | None:
    """Return a locale if the text contains a recognised Indic script."""
    for ch in text:
        cp = ord(ch)
        for rng, locale in _SCRIPT_RANGES:
            if cp in rng:
                # Devanagari is shared by Hindi + Marathi. Default to hi-IN;
                # OpenAI distinguishes only if the user actually picked mr-IN.
                return locale
    return None


# ---------------------------------------------------------------------------
# Main detector
# ---------------------------------------------------------------------------


async def detect_language(text: str) -> str:
    """Return a BCP-47 code from SUPPORTED_LOCALES for the given user text.

    Falls back to en-IN on any error. Never raises.
    """
    text = (text or "").strip()
    if not text:
        return _FALLBACK_LOCALE

    # 1. Script-based sniff — Unicode block tells us the language for free.
    sniffed = _script_sniff(text)
    if sniffed is not None:
        return sniffed

    # 2. Cache lookup for previously-classified Latin-script messages.
    key = _cache_key(text)
    cached = _cache_get(key)
    if cached is not None:
        return cached

    # 3. OpenAI classification — tight prompt, single token response.
    if not settings.openai_api_key:
        return _FALLBACK_LOCALE

    try:
        from openai import AsyncOpenAI  # type: ignore[import]
    except Exception as exc:
        _log.warning("lang_id.openai_sdk_missing", error=str(exc))
        return _FALLBACK_LOCALE

    client = AsyncOpenAI(api_key=settings.openai_api_key)
    allowed = ", ".join(SUPPORTED_LOCALES)
    system = (
        "You classify the input text into one of these BCP-47 codes: "
        f"{allowed}. Reply with the code only — no prose, no punctuation. "
        "If the text is short or ambiguous Latin-script content, prefer "
        "en-IN. Romanised Hindi/Tamil/etc. (e.g. 'main aaj busy hoon', "
        "'unaiku epdi iruku') maps to the underlying language."
    )

    try:
        response = await asyncio.wait_for(
            client.chat.completions.create(
                model=_MODEL,
                messages=[
                    {"role": "system", "content": system},
                    {"role": "user", "content": text[:500]},  # tight input cap
                ],
                temperature=0.0,
                max_tokens=8,
            ),
            timeout=4.0,
        )
    except asyncio.TimeoutError:
        _log.warning("lang_id.openai_timeout")
        return _FALLBACK_LOCALE
    except Exception as exc:
        _log.warning("lang_id.openai_failed", error=str(exc))
        return _FALLBACK_LOCALE

    raw = (response.choices[0].message.content or "").strip()
    # Be generous — the model sometimes adds quotes / punctuation / spaces.
    cleaned = raw.strip("\"' .,;:").lower()
    # Normalise common case variants.
    for code in SUPPORTED_LOCALES:
        if cleaned == code.lower() or cleaned == code.split("-")[0].lower():
            _cache_set(key, code)
            return code

    _log.info("lang_id.unrecognised", raw=raw[:40])
    _cache_set(key, _FALLBACK_LOCALE)
    return _FALLBACK_LOCALE


# Convenience for tests / dependency injection.
_detect_impl: Callable[[str], Awaitable[str]] = detect_language


def _set_detector(impl: Callable[[str], Awaitable[str]]) -> None:
    """Allow tests to inject a deterministic detector."""
    global _detect_impl
    _detect_impl = impl
