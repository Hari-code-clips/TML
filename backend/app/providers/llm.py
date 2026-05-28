"""Shared LLMResponse model used by all provider modules."""

from __future__ import annotations

from pydantic import BaseModel


class LLMResponse(BaseModel):
    text: str
    structured: dict | None = None
    tool_calls: list[dict] = []
    provider_used: str
    latency_ms: int
