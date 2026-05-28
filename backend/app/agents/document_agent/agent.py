"""Document Agent sub-agent."""

from __future__ import annotations

from typing import Type

from pydantic import BaseModel

from app.agents.base import BaseSubAgent
from app.agents.registry import register_sub_agent
from app.agents.document_agent.output_schema import DocumentStructured


class DocumentAgentSubAgent(BaseSubAgent):
    """Handles KYC, loan application drafting, and RTO documentation."""

    name = "document_agent"
    system_prompt_path = "document_agent/prompt.md"
    output_schema: Type[BaseModel] = DocumentStructured
    tools: list[str] = ["submit_kyc", "draft_loan_application", "prepare_rto_docs"]

    def _build_summary(self, structured: dict, entities: dict) -> str:
        parts: list[str] = []
        kyc = structured.get("kyc_status") or {}
        if kyc.get("status") == "submitted":
            parts.append("KYC documents submitted successfully.")
        loan = structured.get("loan_application") or {}
        if loan.get("draft_id"):
            parts.append(f"Loan application drafted (ID: {loan['draft_id']}).")
        rto = structured.get("rto_progress") or {}
        if rto.get("docs_required"):
            n = len(rto["docs_required"])
            parts.append(f"RTO checklist prepared with {n} document{'s' if n != 1 else ''}.")
        return " ".join(parts) if parts else "Documentation process initiated."


register_sub_agent("document_agent", DocumentAgentSubAgent(), metadata={
    "display_name": "Document Agent",
    "charter": "Guide document submission, verify completeness, and prepare RTO checklist for delivery.",
    "lifecycle_stage": "buyer",
    "icon": "upload_file",
})
