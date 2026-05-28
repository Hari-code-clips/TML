"""First Drive Agent output schema."""

from __future__ import annotations

from typing import Literal

from pydantic import BaseModel


class FirstDriveStructured(BaseModel):
    feedback_captured: bool = False
    nps: int | None = None
    nps_category: str | None = None  # promoter | passive | detractor
    comments: str = ""
    escalation_needed: bool = False
    referral_suggested: bool = False
    visual_hint: Literal["first_drive_feedback"] = "first_drive_feedback"
