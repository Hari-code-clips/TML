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


def _sanitize_schema(schema: dict) -> dict:
    """Strip keys Gemini Developer API rejects.

    Pydantic v2 emits `additionalProperties: false` and `title` fields that
    Gemini's Developer-API JSON-schema validator does not accept (it only
    permits these in Enterprise Agent Platform mode). We also resolve any
    $defs/$ref pairs Pydantic uses for nested models.
    """
    if not isinstance(schema, dict):
        return schema

    defs = schema.get("$defs") or schema.get("definitions") or {}

    def _walk(node):
        if isinstance(node, dict):
            # Inline $ref to its definition
            ref = node.get("$ref")
            if ref and ref.startswith("#/$defs/"):
                def_name = ref.split("/")[-1]
                if def_name in defs:
                    return _walk(defs[def_name])
            cleaned = {}
            for k, v in node.items():
                if k in ("additionalProperties", "title", "$defs", "definitions", "discriminator"):
                    continue
                cleaned[k] = _walk(v)
            return cleaned
        if isinstance(node, list):
            return [_walk(x) for x in node]
        return node

    return _walk(schema)


def _tools_to_function_declarations(tools: list) -> list[dict]:
    """Convert Tool registry objects to Gemini function declarations."""
    declarations = []
    for tool in tools:
        try:
            schema = _sanitize_schema(tool.parameters.model_json_schema())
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
            # Sanitize the JSON schema (Gemini Developer API rejects
            # additionalProperties / $defs / discriminator at top level).
            config_kwargs["response_schema"] = _sanitize_schema(
                response_schema.model_json_schema()
            )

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
