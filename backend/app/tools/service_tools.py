"""Service tools — service status, slots, invoice explanation, booking, callback.

Wires tools to app/adapters/dealer_dms.py.
Registered at import time.
"""

from __future__ import annotations

from pydantic import BaseModel, ConfigDict

from app.tools.registry import ReversibilityTag, Tool, register_tool


# ---------------------------------------------------------------------------
# Parameter models
# ---------------------------------------------------------------------------


class GetServiceStatusParams(BaseModel):
    model_config = ConfigDict(extra="forbid")
    vin: str


class GetServiceSlotsParams(BaseModel):
    model_config = ConfigDict(extra="forbid")
    city: str
    model_id: str
    preferred_center_id: str | None = None
    customer_id: str | None = None


class ExplainInvoiceLineParams(BaseModel):
    model_config = ConfigDict(extra="forbid")
    invoice_id: str
    line_item: str


class BookServiceSlotParams(BaseModel):
    model_config = ConfigDict(extra="forbid")
    vin: str
    center_id: str
    slot: str
    service_type: str


class RequestTechnicianCallbackParams(BaseModel):
    model_config = ConfigDict(extra="forbid")
    vin: str
    topic: str
    preferred_time: str | None = None


# ---------------------------------------------------------------------------
# Handlers
# ---------------------------------------------------------------------------


async def _handle_get_service_status(vin: str) -> dict:
    from app.adapters.dealer_dms import get_service_status
    return await get_service_status(vin)


async def _handle_get_service_slots(
    city: str,
    model_id: str,
    preferred_center_id: str | None = None,
    customer_id: str | None = None,
) -> dict:
    from app.adapters.dealer_dms import get_service_slots
    from app.utils.plus_check import get_customer_plus_tier, is_priority_tier
    from datetime import datetime, timezone

    result = await get_service_slots(city, model_id, preferred_center_id)

    tier = await get_customer_plus_tier(customer_id)
    if is_priority_tier(tier):
        # Prepend a priority slot showing the earliest possible time
        now = datetime.now(timezone.utc)
        priority_slot = {
            "center_id": "PLUS-PRIORITY",
            "center_name": "Tata Concierge Plus — Priority Lane",
            "slot_iso": now.replace(hour=7, minute=30, second=0, microsecond=0).isoformat(),
            "duration_min": 90,
            "service_type": "Priority Service Slot",
            "price_estimate_inr": 0,
            "plus_priority": True,
            "plus_badge": "PLUS PRIORITY",
            "plus_tier": tier,
        }
        result["slots"] = [priority_slot] + result.get("slots", [])
        result["plus_priority_available"] = True

    return result


async def _handle_explain_invoice_line(invoice_id: str, line_item: str) -> dict:
    from app.adapters.dealer_dms import explain_invoice_line
    return await explain_invoice_line(invoice_id, line_item)


async def _handle_book_service_slot(
    vin: str,
    center_id: str,
    slot: str,
    service_type: str,
) -> dict:
    from app.adapters.dealer_dms import book_service_slot
    return await book_service_slot(vin, center_id, slot, service_type)


async def _handle_request_technician_callback(
    vin: str,
    topic: str,
    preferred_time: str | None = None,
) -> dict:
    from app.adapters.dealer_dms import request_technician_callback
    return await request_technician_callback(vin, topic, preferred_time)


# ---------------------------------------------------------------------------
# Tool registrations
# ---------------------------------------------------------------------------

register_tool(Tool(
    name="get_service_status",
    description=(
        "Get the current service status for a vehicle VIN from the dealer DMS. "
        "Returns stage, technician, ETA, and estimated bill. Requires authenticated customer."
    ),
    parameters=GetServiceStatusParams,
    reversibility=ReversibilityTag.READ_ONLY,
    handler=_handle_get_service_status,
    owner_agent="service",
))

register_tool(Tool(
    name="get_service_slots",
    description=(
        "Get available service booking slots at certified Tata service centers "
        "in a given city for a model."
    ),
    parameters=GetServiceSlotsParams,
    reversibility=ReversibilityTag.READ_ONLY,
    handler=_handle_get_service_slots,
    owner_agent="service",
))

register_tool(Tool(
    name="explain_invoice_line",
    description=(
        "Get a plain-English explanation of a service invoice line item "
        "with policy compliance check."
    ),
    parameters=ExplainInvoiceLineParams,
    reversibility=ReversibilityTag.READ_ONLY,
    handler=_handle_explain_invoice_line,
    owner_agent="service",
))

register_tool(Tool(
    name="book_service_slot",
    description=(
        "Book a service slot for a vehicle at a certified Tata service center. "
        "Reversible up to 4 hours before the slot."
    ),
    parameters=BookServiceSlotParams,
    reversibility=ReversibilityTag.REVERSIBLE,
    handler=_handle_book_service_slot,
    owner_agent="service",
))

register_tool(Tool(
    name="request_technician_callback",
    description=(
        "Schedule a callback from the vehicle's assigned technician. "
        "Reversible up to 30 minutes before the scheduled time."
    ),
    parameters=RequestTechnicianCallbackParams,
    reversibility=ReversibilityTag.REVERSIBLE,
    handler=_handle_request_technician_callback,
    owner_agent="service",
))
