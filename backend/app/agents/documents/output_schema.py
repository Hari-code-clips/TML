"""Documents sub-agent output schema."""

from __future__ import annotations

from typing import Literal

from pydantic import BaseModel


class DocumentEntry(BaseModel):
    document_id: str
    type: str  # "rc" | "insurance" | "warranty" | "manual" | "service_history"
    display_name: str
    valid_until: str | None = None
    size_bytes: int | None = None
    download_url: str | None = None
    url_expires_in_seconds: int | None = None


class DocumentsStructured(BaseModel):
    documents: list[DocumentEntry] = []
    requires_auth: bool = False
    visual_hint: Literal["document_gallery"] = "document_gallery"
