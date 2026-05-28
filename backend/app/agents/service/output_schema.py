"""Service sub-agent output schema."""

from __future__ import annotations

from typing import Literal

from pydantic import BaseModel


class ServiceStatus(BaseModel):
    vin: str
    stage: str
    stage_label: str
    center: dict
    technician: dict
    eta: str
    estimated_bill_inr: int


class ServiceSlot(BaseModel):
    center_id: str
    center_name: str
    slot_iso: str
    duration_min: int
    service_type: str
    price_estimate_inr: int


class InvoiceExplanation(BaseModel):
    invoice_id: str
    line_item: str
    explanation: str
    policy_compliance: str
    reference_url: str


class ServiceStructured(BaseModel):
    service_status: ServiceStatus | None = None
    available_slots: list[ServiceSlot] | None = None
    invoice_explanation: InvoiceExplanation | None = None
    callback_scheduled: dict | None = None
    requires_auth: bool = False
    visual_hint: Literal[
        "service_status", "service_slots", "invoice_breakdown"
    ] = "service_status"
