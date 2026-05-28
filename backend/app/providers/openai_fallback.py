"""OpenAI GPT fallback provider.

Used when Gemini is rate-limited/unavailable or killswitch is active.
"""

from __future__ import annotations

import json
import time
from typing import Type

from pydantic import BaseModel

from app.providers.exceptions import ProviderUnavailable
from app.providers.llm import LLMResponse


def _tools_to_openai_functions(tools: list) -> list[dict]:
    """Convert Tool registry objects to OpenAI function-calling schema."""
    functions = []
    for tool in tools:
        try:
            schema = tool.parameters.model_json_schema()
            schema.pop("title", None)
            functions.append({
                "type": "function",
                "function": {
                    "name": tool.name,
                    "description": tool.description,
                    "parameters": schema,
                },
            })
        except Exception:
            continue
    return functions


async def call_openai(
    *,
    messages: list[dict],
    tools: list | None = None,
    response_schema: Type[BaseModel] | None = None,
    temperature: float = 0.4,
) -> LLMResponse:
    """Call OpenAI GPT. Raises ProviderUnavailable on failure."""
    from app.config import settings

    if not settings.openai_api_key:
        raise ProviderUnavailable("OPENAI_API_KEY is not set")

    try:
        from openai import AsyncOpenAI
    except ImportError as exc:
        raise ProviderUnavailable(f"openai SDK not installed: {exc}") from exc

    t0 = time.monotonic()

    try:
        client = AsyncOpenAI(api_key=settings.openai_api_key)

        kwargs: dict = {
            "model": "gpt-4o",
            "messages": messages,
            "temperature": temperature,
        }

        if tools:
            openai_tools = _tools_to_openai_functions(tools)
            if openai_tools:
                kwargs["tools"] = openai_tools
                kwargs["tool_choice"] = "auto"

        if response_schema is not None:
            # Structured output via JSON schema
            schema = response_schema.model_json_schema()
            kwargs["response_format"] = {
                "type": "json_schema",
                "json_schema": {
                    "name": response_schema.__name__,
                    "schema": schema,
                    "strict": False,
                },
            }

        response = await client.chat.completions.create(**kwargs)
        latency_ms = int((time.monotonic() - t0) * 1000)

        msg = response.choices[0].message
        text = msg.content or ""
        tool_calls: list[dict] = []
        structured: dict | None = None

        if msg.tool_calls:
            for tc in msg.tool_calls:
                try:
                    args = json.loads(tc.function.arguments)
                except json.JSONDecodeError:
                    args = {}
                tool_calls.append({"name": tc.function.name, "args": args})

        if response_schema is not None and text:
            try:
                structured = json.loads(text)
            except json.JSONDecodeError:
                structured = {"raw": text}

        return LLMResponse(
            text=text if response_schema is None else "",
            structured=structured,
            tool_calls=tool_calls,
            provider_used="gpt-4o",
            latency_ms=latency_ms,
        )

    except Exception as exc:
        raise ProviderUnavailable(f"OpenAI unavailable: {exc}") from exc
