"""Documents sub-agent — RC, insurance, warranty, manual, service history."""

from __future__ import annotations

from typing import Type

from pydantic import BaseModel

from app.agents.base import BaseSubAgent
from app.agents.registry import register_sub_agent
from app.agents.documents.output_schema import DocumentsStructured


class DocumentsSubAgent(BaseSubAgent):
    """Documents sub-agent — fetches and explains vehicle documents."""

    name = "documents"
    system_prompt_path = "documents/prompt.md"
    output_schema: Type[BaseModel] = DocumentsStructured
    tools: list[str] = [
        "list_documents",
        "fetch_document_url",
    ]

    def _build_summary(self, structured: dict, entities: dict) -> str:
        if structured.get("requires_auth"):
            return "Please verify your identity to access your vehicle documents."

        docs = structured.get("documents", [])
        n = len(docs)
        if n == 0:
            return "No documents on file. Documents become available after vehicle delivery."

        expiring = [
            d for d in docs
            if d.get("valid_until") and "2025" in d.get("valid_until", "")
        ]
        summary = f"{n} document(s) on file."
        if expiring:
            names = ", ".join(d.get("display_name", "") for d in expiring[:2])
            summary += f" Expiring soon: {names} — consider renewal."
        return summary


# Register singleton at import time
register_sub_agent("documents", DocumentsSubAgent(), metadata={
    "display_name": "Documents",
    "charter": "Fetch and download your RC, insurance certificate, warranty card, and owner manuals.",
    "lifecycle_stage": "owner",
    "icon": "description",
})
