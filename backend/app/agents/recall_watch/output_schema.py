"""Recall Watch output schema."""

from __future__ import annotations

from typing import Literal

from pydantic import BaseModel


class RecallDetail(BaseModel):
    recall_id: str
    model_id: str
    issue: str
    severity: str  # critical | safety | service
    announced_on: str | None = None
    fix_window_days: int | None = None


class RecallStructured(BaseModel):
    vin: str = ""
    affected: bool = False
    recall_count: int = 0
    recall_details: list[RecallDetail] = []
    repair_slot: dict | None = None
    visual_hint: Literal["recall_notice"] = "recall_notice"
