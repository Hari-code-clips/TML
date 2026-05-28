"""Service sub-agent — service status, booking, invoice explanation via Dealer DMS."""

from __future__ import annotations

from typing import Type

from pydantic import BaseModel

from app.agents.base import BaseSubAgent
from app.agents.registry import register_sub_agent
from app.agents.service.output_schema import ServiceStructured


_STAGE_LABELS = {
    "received": "Received — waiting for inspection",
    "inspection": "In inspection",
    "awaiting_part": "Awaiting part",
    "ready": "Ready for pickup",
}


class ServiceSubAgent(BaseSubAgent):
    """Service sub-agent — explains service status and handles booking."""

    name = "service"
    system_prompt_path = "service/prompt.md"
    output_schema: Type[BaseModel] = ServiceStructured
    tools: list[str] = [
        "get_service_status",
        "get_service_slots",
        "explain_invoice_line",
        "book_service_slot",
        "request_technician_callback",
    ]

    def _build_summary(self, structured: dict, entities: dict) -> str:
        parts: list[str] = []

        if structured.get("requires_auth"):
            return "Please verify your identity with a phone OTP to view your vehicle's service status."

        status = structured.get("service_status")
        if status:
            stage = status.get("stage", "")
            label = _STAGE_LABELS.get(stage, stage)
            center = status.get("center", {})
            eta = status.get("eta", "")
            bill = status.get("estimated_bill_inr", 0)
            parts.append(
                f"Your vehicle is at {center.get('name', 'the service center')}: {label}. "
                f"Estimated bill: ₹{bill:,}. ETA: {eta[:10] if eta else 'TBD'}."
            )

        slots = structured.get("available_slots")
        if slots and not status:
            n = len(slots) if isinstance(slots, list) else 0
            parts.append(f"{n} service slots available. Check the panel to book.")

        invoice = structured.get("invoice_explanation")
        if invoice:
            compliance = invoice.get("policy_compliance", "")
            parts.append(
                f"Invoice line '{invoice.get('line_item', '')}' is {compliance}. "
                f"{invoice.get('explanation', '')[:120]}"
            )

        callback = structured.get("callback_scheduled")
        if callback:
            parts.append(f"Technician callback scheduled for {callback.get('scheduled_for', 'later')[:16]}.")

        return " ".join(parts) if parts else "Service information retrieved."


# Register singleton at import time
register_sub_agent("service", ServiceSubAgent(), metadata={
    "display_name": "Service",
    "charter": "Check workshop status, book service appointments, explain your invoice, and schedule next service.",
    "lifecycle_stage": "owner",
    "icon": "build",
})
