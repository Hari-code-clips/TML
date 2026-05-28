"""RTO proxy mock adapter — Regional Transport Office interactions.

Phase D scope: mock only. Real wiring is a follow-up project.
"""

from __future__ import annotations

from datetime import datetime, timedelta, timezone
from uuid import uuid4


async def initiate_rto_registration(
    customer_id: str,
    vehicle_model: str,
    chassis_number: str,
    engine_number: str,
    city: str,
) -> dict:
    """Initiate RTO vehicle registration. Returns application tracking number."""
    return {
        "rto_application_id": f"RTO-{str(uuid4())[:8].upper()}",
        "customer_id": customer_id,
        "vehicle_model": vehicle_model,
        "chassis_number": chassis_number,
        "engine_number": engine_number,
        "city": city,
        "status": "submitted",
        "expected_completion_days": 15,
        "note": "Physical inspection required. Tata dealer will coordinate.",
    }


async def get_rto_status(rto_application_id: str) -> dict:
    """Get RTO registration application status."""
    stages = ["documents_verified", "payment_pending", "inspection_scheduled", "registered"]
    h = hash(rto_application_id) % len(stages)
    return {
        "rto_application_id": rto_application_id,
        "current_stage": stages[h],
        "progress_pct": (h + 1) * 25,
        "registration_number": f"TS{str(abs(hash(rto_application_id)))[:6]}" if h == 3 else None,
        "note": "All stages handled by Tata Motors authorized dealer on your behalf.",
    }


async def prepare_rto_docs(
    customer_id: str,
    vehicle_model: str,
    registration_city: str,
) -> dict:
    """Prepare the checklist and pre-filled RTO documentation."""
    docs_required = [
        {"doc": "Form 20 (Application for Registration)", "status": "pre_filled", "source": "dealer"},
        {"doc": "Form 21 (Sale Certificate)", "status": "pre_filled", "source": "manufacturer"},
        {"doc": "Form 22 (Roadworthiness)", "status": "pre_filled", "source": "manufacturer"},
        {"doc": "Insurance Certificate", "status": "required_from_customer"},
        {"doc": "Address Proof", "status": "required_from_customer"},
        {"doc": "Photo ID", "status": "required_from_customer"},
        {"doc": "PAN Card", "status": "required_from_customer"},
    ]

    return {
        "customer_id": customer_id,
        "vehicle_model": vehicle_model,
        "registration_city": registration_city,
        "docs_required": docs_required,
        "estimated_rto_fees_inr": _estimate_rto_fees(registration_city),
        "timeline_days": 15,
        "note": "Dealer handles RTO submission on your behalf. You provide original documents.",
    }


def _estimate_rto_fees(city: str) -> int:
    """Rough RTO fee estimate by city tier."""
    city_lower = city.lower()
    if any(c in city_lower for c in ["mumbai", "delhi", "bengaluru", "bangalore", "chennai", "kolkata"]):
        return 15_000
    elif any(c in city_lower for c in ["pune", "hyderabad", "ahmedabad", "surat"]):
        return 12_000
    return 9_000
