"""Gemini 2.5 Flash Image provider — visual generation for the Visualizer Agent.

Safety filter per ARCHITECTURE.md §10:
  - Rejects non-Tata vehicles
  - Rejects real Tata employees
  - Rejects inappropriate scenes

When the Gemini Image API key is referer-restricted or unavailable, degrades
gracefully by returning stub image URLs with stub=True flag.
"""

from __future__ import annotations

import os
import re
from typing import Literal

import structlog

_log = structlog.get_logger(__name__)

# Safety filter — blocked patterns
_BLOCKED_PATTERNS: list[re.Pattern[str]] = [
    re.compile(r"\b(honda|maruti|hyundai|toyota|ford|volkswagen|vw|bmw|audi|mercedes|renault|kia|mahindra|mg|jeep|nissan|suzuki)\b", re.I),
    re.compile(r"\b(ratan tata|N chandrasekaran|shailesh chandra|any ceo|real person)\b", re.I),
    re.compile(r"\b(nude|naked|explicit|violent|weapon|blood|gore)\b", re.I),
]

# Stub image URLs returned when Gemini Image is unavailable
_STUB_URLS = [
    "https://s7ap1.scene7.com/is/image/tatamotors/nexon-ev-family-concept-1?$HL-640-480-D$",
    "https://s7ap1.scene7.com/is/image/tatamotors/harrier-family-concept-2?$HL-640-480-D$",
    "https://s7ap1.scene7.com/is/image/tatamotors/safari-family-concept-3?$HL-640-480-D$",
]


def validate_prompt(prompt: str) -> bool:
    """Return True if the prompt passes safety filters, False if it must be rejected."""
    for pattern in _BLOCKED_PATTERNS:
        if pattern.search(prompt):
            return False
    return True


async def generate_visual(
    prompt: str,
    model_id: str,
    scene_hint: str,
    family_hint: str | None = None,
    n: int = 3,
) -> list[dict]:
    """Generate n contextual images via Gemini 2.5 Flash Image.

    Returns a list of dicts with keys:
        url: str
        provenance: str  — always "Concept · AI-generated"
        stub: bool       — True when falling back to stub URLs

    Raises ValueError if the prompt fails safety validation.
    """
    if not validate_prompt(prompt):
        raise ValueError(
            f"Image generation prompt rejected by safety filter: '{prompt[:80]}...'"
        )

    # Build enriched prompt
    family_clause = f" with {family_hint}" if family_hint else ""
    enriched = (
        f"Tata {model_id} {scene_hint}{family_clause}. "
        f"Lifestyle automotive photograph. Official Tata Motors visual style. "
        f"India setting. No text overlays. High quality. {prompt}"
    )

    images: list[dict] = []

    use_mocks = os.getenv("PROVIDER_USE_MOCKS", "false").lower() == "true"

    if not use_mocks:
        try:
            images = await _call_gemini_image_api(enriched, n)
        except Exception as exc:
            _log.warning("gemini_image.api_failed", error=str(exc), using_stubs=True)
            # Fall through to stubs

    if not images:
        # Stub fallback
        for i in range(min(n, len(_STUB_URLS))):
            images.append({
                "url": _STUB_URLS[i],
                "provenance": "Concept · AI-generated",
                "stub": True,
            })

    return images


async def _call_gemini_image_api(prompt: str, n: int) -> list[dict]:
    """Make the actual Gemini Image API call.

    Uses the Gemini 2.5 Flash model with image output enabled.
    Returns empty list if unavailable.
    """
    import google.generativeai as genai  # type: ignore[import]

    api_key = os.getenv("GEMINI_API_KEY", "")
    if not api_key:
        return []

    genai.configure(api_key=api_key)

    # Gemini Flash image generation (imagen-3 or flash-image variant)
    # NOTE: If this specific model/feature is not yet available in the key's quota,
    # the except block in generate_visual() will catch it and serve stubs.
    model = genai.GenerativeModel("gemini-2.0-flash-exp")

    images: list[dict] = []
    for _ in range(min(n, 3)):
        response = await model.generate_content_async(
            prompt,
            generation_config={"response_modalities": ["IMAGE"]},
        )
        # Extract image bytes if available
        for part in response.candidates[0].content.parts:
            if hasattr(part, "inline_data") and part.inline_data:
                # Return as data URI
                mime = part.inline_data.mime_type
                import base64
                b64 = base64.b64encode(part.inline_data.data).decode()
                images.append({
                    "url": f"data:{mime};base64,{b64[:64]}...",  # abbreviated for logging
                    "provenance": "Concept · AI-generated",
                    "stub": False,
                })
                break
        if not images or len(images) >= n:
            break

    return images
