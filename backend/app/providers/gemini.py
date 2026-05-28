"""Gemini 2.5 Pro provider wrapper.

Routes to google-genai SDK. Surfaces all errors as ProviderUnavailable or
ProviderRateLimited so the call_llm router can handle fallback.
"""

from __future__ import annotations

import json
import time
from typing import Type

from pydantic import BaseModel

from app.providers.exceptions import ProviderRateLimited, ProviderUnavailable
from app.providers.llm import LLMResponse


def _tools_to_function_declarations(tools: list) -> list[dict]:
    """Convert Tool registry objects to Gemini function declarations."""
    declarations = []
    for tool in tools:
        try:
            schema = tool.parameters.model_json_schema()
            # Remove title from top-level and properties
            schema.pop("title", None)
            for prop in schema.get("properties", {}).values():
                prop.pop("title", None)
            declarations.append({
                "name": tool.name,
                "description": tool.description,
                "parameters": schema,
            })
        except Exception:
            continue
    return declarations


def _convert_messages(messages: list[dict]) -> tuple[str | None, list[dict]]:
    """Split messages into system_instruction + contents list."""
    system_instruction = None
    contents = []
    for msg in messages:
        role = msg.get("role", "user")
        content = msg.get("content", "")
        if role == "system":
            system_instruction = content
        else:
            # Gemini uses 'user' and 'model'
            gemini_role = "model" if role == "assistant" else "user"
            contents.append({
                "role": gemini_role,
                "parts": [{"text": content}],
            })
    return system_instruction, contents


async def call_gemini(
    *,
    messages: list[dict],
    tools: list | None = None,
    response_schema: Type[BaseModel] | None = None,
    temperature: float = 0.4,
) -> LLMResponse:
    """Call Gemini 2.5 Pro. Raises ProviderUnavailable/ProviderRateLimited on failure."""
    from app.config import settings

    if not settings.gemini_api_key:
        raise ProviderUnavailable("GEMINI_API_KEY is not set")

    try:
        import google.genai as genai
        from google.genai.types import GenerateContentConfig
    except ImportError as exc:
        raise ProviderUnavailable(f"google-genai SDK not installed: {exc}") from exc

    t0 = time.monotonic()

    try:
        client = genai.Client(api_key=settings.gemini_api_key)

        system_instruction, contents = _convert_messages(messages)

        config_kwargs: dict = {
            "temperature": temperature,
        }

        if system_instruction:
            config_kwargs["system_instruction"] = system_instruction

        if tools:
            decls = _tools_to_function_declarations(tools)
            if decls:
                config_kwargs["tools"] = [{"function_declarations": decls}]

        if response_schema is not None:
            config_kwargs["response_mime_type"] = "application/json"
            config_kwargs["response_schema"] = response_schema

        config = GenerateContentConfig(**config_kwargs)

        response = await client.aio.models.generate_content(
            model="gemini-2.5-pro",
            contents=contents,
            config=config,
        )

        latency_ms = int((time.monotonic() - t0) * 1000)

        # Extract tool calls
        tool_calls: list[dict] = []
        text_parts: list[str] = []
        structured: dict | None = None

        candidate = response.candidates[0] if response.candidates else None
        if candidate and candidate.content and candidate.content.parts:
            for part in candidate.content.parts:
                if hasattr(part, "function_call") and part.function_call:
                    fc = part.function_call
                    tool_calls.append({
                        "name": fc.name,
                        "args": dict(fc.args) if fc.args else {},
                    })
                elif hasattr(part, "text") and part.text:
                    text_parts.append(part.text)

        text = "".join(text_parts)

        # Parse structured output
        if response_schema is not None and text:
            try:
                parsed = json.loads(text)
                structured = parsed
            except json.JSONDecodeError:
                structured = {"raw": text}

        return LLMResponse(
            text=text if response_schema is None else "",
            structured=structured,
            tool_calls=tool_calls,
            provider_used="gemini-2.5-pro",
            latency_ms=latency_ms,
        )

    except Exception as exc:
        exc_str = str(exc).lower()
        if "rate" in exc_str or "quota" in exc_str or "429" in exc_str:
            raise ProviderRateLimited(f"Gemini rate limited: {exc}") from exc
        raise ProviderUnavailable(f"Gemini unavailable: {exc}") from exc
