"""Sales sub-agent output schema."""

from __future__ import annotations

from typing import Literal

from pydantic import BaseModel


class ModelRecommendation(BaseModel):
    model_id: str
    display_name: str
    segment: str
    starting_price_inr: int
    powertrain: str
    fit_reason: str


class VariantDetail(BaseModel):
    model_id: str
    variant: str
    color: str | None = None
    features: list[str] = []


class PriceBreakdown(BaseModel):
    model_id: str
    variant: str
    city: str
    ex_showroom_inr: int
    rto_inr: int
    insurance_handling_inr: int
    on_road_inr: int


class SalesStructured(BaseModel):
    recommended_models: list[ModelRecommendation] = []
    selected_variant: VariantDetail | None = None
    on_road_price: PriceBreakdown | None = None
    next_action: Literal["browse", "compare", "configure", "test_drive", "reserve"] = "browse"
    visual_hint: Literal["model_card", "model_comparison", "generated_image"] = "model_card"
