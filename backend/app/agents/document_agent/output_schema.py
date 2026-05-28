"""Document Agent output schema."""

from __future__ import annotations

from typing import Literal

from pydantic import BaseModel


class DocumentStructured(BaseModel):
    kyc_status: dict | None = None
    loan_application: dict | None = None
    rto_progress: dict | None = None
    docs_pending: list[str] = []
    visual_hint: Literal["document_onboarding"] = "document_onboarding"
