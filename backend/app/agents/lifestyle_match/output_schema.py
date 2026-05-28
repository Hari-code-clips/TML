"""Lifestyle Match sub-agent output schema."""

from __future__ import annotations

from typing import Literal

from pydantic import BaseModel


class ModelRecommendation(BaseModel):
    model_id: str
    display_name: str
    confidence: float  # 0.0-1.0
    fit_reason: str
    starting_price_inr: int | None = None
    powertrain: str | None = None


class LifestyleMatchStructured(BaseModel):
    top_recommendations: list[ModelRecommendation] = []
    quiz_state: Literal["asking", "recommending"] = "asking"
    next_question: str | None = None
    profile_summary: dict | None = None
    visual_hint: Literal["lifestyle_quiz", "model_recommendations"] = "lifestyle_quiz"
