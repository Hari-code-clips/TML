"""Provider routing layer.

call_llm() is the single entry point for all LLM calls in the system.
Routes to: mock (dev/CI) → Gemini primary → OpenAI fallback.
"""

from __future__ import annotations

from typing import Type

from pydantic import BaseModel

from app.providers.exceptions import ProviderRateLimited, ProviderUnavailable
from app.providers.llm import LLMResponse
from app.audit import logger as audit

__all__ = [
    "call_llm",
    "LLMResponse",
    "ProviderUnavailable",
    "ProviderRateLimited",
]


async def _emit_fallback_event(reason: str, provider_used: str) -> None:
    """Audit log a provider.fallback event."""
    try:
        await audit.log(
            "provider.fallback",
            payload={"reason": reason, "fallback_to": provider_used},
        )
    except Exception:
        pass  # Never block on audit failure


async def call_llm(
    *,
    messages: list[dict],
    tools: list | None = None,
    response_schema: Type[BaseModel] | None = None,
    temperature: float = 0.4,
    stream: bool = False,
    state: dict | None = None,
) -> LLMResponse:
    """Route LLM call to mock / Gemini / OpenAI.

    Args:
        messages: Conversation messages [{role, content}].
        tools: Tool registry objects, converted internally.
        response_schema: Pydantic model for structured output.
        temperature: Sampling temperature.
        stream: If True, streaming is requested (not yet implemented; ignored in M3).
        state: ConciergeState dict forwarded to mock for context.

    Returns:
        LLMResponse with text, structured, tool_calls, provider_used, latency_ms.

    Never raises — all provider exceptions are caught and handled here.
    """
    from app.config import settings

    # -----------------------------------------------------------------------
    # Mock path — always used in dev/CI (PROVIDER_USE_MOCKS=true default)
    # -----------------------------------------------------------------------
    if settings.provider_use_mocks:
        from app.providers.mock import call_mock
        raw = await call_mock(
            messages=messages,
            tools=tools,
            response_schema=response_schema,
            state=state,
        )
        return LLMResponse(**raw)

    # -----------------------------------------------------------------------
    # Real provider path
    # -----------------------------------------------------------------------
    # If killswitch is active, skip Gemini entirely
    if settings.provider_fallback_killswitch:
        await _emit_fallback_event("killswitch_active", "openai")
        return await _call_openai(messages, tools, response_schema, temperature)

    # Try Gemini first
    try:
        from app.providers.gemini import call_gemini
        return await call_gemini(
            messages=messages,
            tools=tools,
            response_schema=response_schema,
            temperature=temperature,
        )
    except (ProviderRateLimited, ProviderUnavailable) as exc:
        await _emit_fallback_event(str(exc), "openai")
        return await _call_openai(messages, tools, response_schema, temperature)
    except Exception as exc:
        # Unexpected Gemini error — attempt fallback
        await _emit_fallback_event(f"gemini_error: {exc}", "openai")
        return await _call_openai(messages, tools, response_schema, temperature)


async def _call_openai(
    messages: list[dict],
    tools: list | None,
    response_schema: Type[BaseModel] | None,
    temperature: float,
) -> LLMResponse:
    """Call OpenAI, surfacing a degraded LLMResponse if it also fails."""
    try:
        from app.providers.openai_fallback import call_openai
        return await call_openai(
            messages=messages,
            tools=tools,
            response_schema=response_schema,
            temperature=temperature,
        )
    except Exception as exc:
        # Both providers failed — return a graceful degraded response
        return LLMResponse(
            text="I'm having trouble reaching my knowledge services right now. Please try again in a moment.",
            structured=None,
            tool_calls=[],
            provider_used="none",
            latency_ms=0,
        )
