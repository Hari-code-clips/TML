"""Dealer DMS (Dealer Management System) mock adapter.

Service scheduling, status, invoice explanation, and technician callbacks.
All values are deterministic from VIN hash or city-based lookups.
No real HTTP.
"""

from __future__ import annotations

import hashlib
from datetime import datetime, timedelta, timezone
from uuid import uuid4

_STAGES = ["received", "inspection", "awaiting_part", "ready"]

_SERVICE_CENTERS = [
    {"id": "SC-HYD-01", "name": "Tata Motors - Tolichowki", "city": "Hyderabad"},
    {"id": "SC-HYD-02", "name": "Tata Motors - Gachibowli", "city": "Hyderabad"},
    {"id": "SC-BLR-01", "name": "Tata Motors - Whitefield", "city": "Bengaluru"},
    {"id": "SC-BLR-02", "name": "Tata Motors - Koramangala", "city": "Bengaluru"},
    {"id": "SC-MUM-01", "name": "Tata Motors - Andheri", "city": "Mumbai"},
    {"id": "SC-DEL-01", "name": "Tata Motors - Gurugram", "city": "Delhi-NCR"},
    {"id": "SC-PUN-01", "name": "Tata Motors - Kothrud", "city": "Pune"},
]

_TECHNICIANS = [
    {"name": "Ravi Kumar", "phone": "+91 98765 00001"},
    {"name": "Suresh Naidu", "phone": "+91 98765 00002"},
    {"name": "Anand Pillai", "phone": "+91 98765 00003"},
    {"name": "Mehul Shah", "phone": "+91 98765 00004"},
    {"name": "Pradeep Rao", "phone": "+91 98765 00005"},
]


def _hash_int(seed: str, n: int) -> int:
    h = int(hashlib.md5(seed.encode()).hexdigest(), 16)  # noqa: S324
    return h % n


async def get_service_status(vin: str) -> dict:
    """Live service center status — deterministic by VIN."""
    h = _hash_int(vin, 1_000_000)
    stage = _STAGES[h % len(_STAGES)]
    center = _SERVICE_CENTERS[h % len(_SERVICE_CENTERS)]
    technician = _TECHNICIANS[h % len(_TECHNICIANS)]

    # ETA: 1-5 days from now
    eta_days = 1 + (h % 5)
    eta = (datetime.now(timezone.utc) + timedelta(days=eta_days)).isoformat()

    # Estimated bill: ₹3,000–₹20,000
    bill = 3000 + (h % 17001)

    return {
        "vin": vin,
        "stage": stage,
        "center": center,
        "technician": technician,
        "eta": eta,
        "estimated_bill_inr": bill,
    }


async def get_service_slots(
    city: str,
    model_id: str,
    preferred_center_id: str | None = None,
) -> dict:
    """Available service slots at certified Tata centers (3-5 slots, next 7 days)."""
    # Find centers for the city
    city_centers = [c for c in _SERVICE_CENTERS if city.lower() in c["city"].lower()]
    if not city_centers:
        city_centers = _SERVICE_CENTERS[:2]  # fallback

    slots = []
    now = datetime.now(timezone.utc)
    slot_count = 3 + _hash_int(city + model_id, 3)  # 3-5

    service_types = ["Periodic Maintenance", "General Repair", "AC Service", "Wheel Alignment"]
    prices = [2500, 4500, 3500, 2000]

    for i in range(slot_count):
        center = city_centers[i % len(city_centers)]
        if preferred_center_id and center["id"] != preferred_center_id:
            # prefer the requested center when possible
            pref = next((c for c in city_centers if c["id"] == preferred_center_id), None)
            if pref:
                center = pref

        offset_days = 1 + i
        slot_dt = (now + timedelta(days=offset_days)).replace(
            hour=9 + (i * 2) % 8, minute=0, second=0, microsecond=0
        )
        svc_idx = i % len(service_types)

        slots.append({
            "center_id": center["id"],
            "center_name": center["name"],
            "slot_iso": slot_dt.isoformat(),
            "duration_min": 90,
            "service_type": service_types[svc_idx],
            "price_estimate_inr": prices[svc_idx],
        })

    return {"city": city, "model_id": model_id, "slots": slots}


_INVOICE_EXPLANATIONS: dict[str, dict] = {
    "labour": {
        "explanation": "Labour charge for technician time at the standard Tata Motors rate (₹400-₹650/hour). This is within the authorised labour rate guideline.",
        "policy_compliance": "compliant",
        "reference_url": "https://fleet.tatamotors.com/service-policy/labour-rates",
    },
    "parts": {
        "explanation": "Genuine Tata OEM part replaced under standard parts policy. Price includes 18% GST and dealer handling.",
        "policy_compliance": "compliant",
        "reference_url": "https://fleet.tatamotors.com/service-policy/parts",
    },
    "ac_gas": {
        "explanation": "R-134a refrigerant refill. Price includes material cost per gram + technician time for leak check.",
        "policy_compliance": "compliant",
        "reference_url": "https://fleet.tatamotors.com/service-policy/ac",
    },
    "consumables": {
        "explanation": "Standard workshop consumables (oils, fluids, cleaning agents). Charged at cost + 10% handling.",
        "policy_compliance": "compliant",
        "reference_url": "https://fleet.tatamotors.com/service-policy/consumables",
    },
}


async def explain_invoice_line(invoice_id: str, line_item: str) -> dict:
    """Plain-English explanation of an invoice line item + policy check."""
    # Match by keyword
    explanation_data = None
    for keyword, data in _INVOICE_EXPLANATIONS.items():
        if keyword.lower() in line_item.lower():
            explanation_data = data
            break

    if explanation_data is None:
        # Generic fallback
        h = _hash_int(line_item, 2)
        explanation_data = {
            "explanation": f"'{line_item}' is a standard service charge. Recommend verifying against your service order sheet.",
            "policy_compliance": "review_needed" if h == 1 else "compliant",
            "reference_url": "https://fleet.tatamotors.com/service-policy",
        }

    return {
        "invoice_id": invoice_id,
        "line_item": line_item,
        **explanation_data,
    }


async def book_service_slot(
    vin: str,
    center_id: str,
    slot: str,
    service_type: str,
) -> dict:
    """Book a service slot. Reversible up to 4h before."""
    try:
        slot_dt = datetime.fromisoformat(slot.replace("Z", "+00:00"))
        reversible_until = (slot_dt - timedelta(hours=4)).isoformat()
    except ValueError:
        reversible_until = slot

    return {
        "booking_id": str(uuid4()),
        "vin": vin,
        "center_id": center_id,
        "slot": slot,
        "service_type": service_type,
        "status": "booked",
        "reversible_until": reversible_until,
    }


async def request_technician_callback(
    vin: str,
    topic: str,
    preferred_time: str | None = None,
) -> dict:
    """Schedule a technician callback. Reversible up to 30 min before."""
    if preferred_time:
        try:
            sched_dt = datetime.fromisoformat(preferred_time.replace("Z", "+00:00"))
        except ValueError:
            sched_dt = datetime.now(timezone.utc) + timedelta(hours=2)
    else:
        sched_dt = datetime.now(timezone.utc) + timedelta(hours=2)

    reversible_until = (sched_dt - timedelta(minutes=30)).isoformat()

    return {
        "callback_id": f"CB-{str(uuid4())[:8].upper()}",
        "vin": vin,
        "topic": topic,
        "scheduled_for": sched_dt.isoformat(),
        "status": "scheduled",
        "reversible_until": reversible_until,
    }
