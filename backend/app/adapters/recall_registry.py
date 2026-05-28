"""Recall registry mock adapter — Tata Motors safety recall data.

Seeds 3 plausible recalls. Real integration would pull from the Tata VCRN
(Vehicle Complaint Registration Number) / SIAM recall portal.

On startup the app calls seed_recalls() to populate the recalls table.
"""

from __future__ import annotations

import re
from datetime import date
from uuid import uuid4


# Seed data — 3 plausible Tata Motors recall campaigns
_RECALL_SEEDS = [
    {
        "id": "550e8400-e29b-41d4-a716-446655440001",
        "model_id": "nexon_ev",
        "vin_range": "MAT4461,MAT4462,MAT4463",  # simplified prefix ranges
        "issue": "Battery management system (BMS) firmware may cause false low-charge warning under certain ambient temperatures. Software update required.",
        "severity": "service",
        "announced_on": date(2026, 3, 15),
        "fix_window_days": 90,
    },
    {
        "id": "550e8400-e29b-41d4-a716-446655440002",
        "model_id": "harrier_ice",
        "vin_range": "MAT8460,MAT8461",
        "issue": "Rear seat belt buckle may disengage under severe impact loads. Replacement of buckle assembly required.",
        "severity": "safety",
        "announced_on": date(2026, 1, 10),
        "fix_window_days": 60,
    },
    {
        "id": "550e8400-e29b-41d4-a716-446655440003",
        "model_id": "punch_ev",
        "vin_range": "MAT5561,MAT5562",
        "issue": "Cabin air filter may require earlier-than-scheduled replacement in high-pollution zones. No safety risk.",
        "severity": "service",
        "announced_on": date(2026, 4, 22),
        "fix_window_days": 180,
    },
]


async def seed_recalls() -> int:
    """Seed recall records if table is empty. Returns count inserted."""
    try:
        from app.db.models import Recall
        from app.db.session import AsyncSessionLocal
        from sqlalchemy import select

        async with AsyncSessionLocal() as db:
            existing = await db.execute(select(Recall).limit(1))
            if existing.scalar_one_or_none() is not None:
                return 0  # already seeded

            count = 0
            for seed in _RECALL_SEEDS:
                row = Recall(
                    id=seed["id"],
                    model_id=seed["model_id"],
                    vin_range=seed["vin_range"],
                    issue=seed["issue"],
                    severity=seed["severity"],
                    announced_on=seed["announced_on"],
                    fix_window_days=seed["fix_window_days"],
                )
                db.add(row)
                count += 1
            await db.commit()
            return count
    except Exception:
        return 0


async def check_recalls(vin: str) -> dict:
    """Check if a VIN is affected by any open recall.

    Matches by checking if any vin_range prefix appears in the VIN.
    """
    matches = []

    try:
        from app.db.models import Recall
        from app.db.session import AsyncSessionLocal
        from sqlalchemy import select

        async with AsyncSessionLocal() as db:
            rows = await db.execute(select(Recall))
            recalls = rows.scalars().all()

            for recall in recalls:
                vin_range = recall.vin_range or ""
                prefixes = [p.strip() for p in vin_range.split(",") if p.strip()]
                affected = any(vin.startswith(prefix) for prefix in prefixes)

                if affected:
                    matches.append({
                        "recall_id": str(recall.id),
                        "model_id": recall.model_id,
                        "issue": recall.issue,
                        "severity": recall.severity,
                        "announced_on": recall.announced_on.isoformat() if recall.announced_on else None,
                        "fix_window_days": recall.fix_window_days,
                    })
    except Exception:
        # DB unavailable — use seed data for smoke testing
        for seed in _RECALL_SEEDS:
            prefixes = [p.strip() for p in seed["vin_range"].split(",")]
            if any(vin.startswith(prefix) for prefix in prefixes):
                matches.append({
                    "recall_id": seed["id"],
                    "model_id": seed["model_id"],
                    "issue": seed["issue"],
                    "severity": seed["severity"],
                    "announced_on": seed["announced_on"].isoformat(),
                    "fix_window_days": seed["fix_window_days"],
                })

    return {
        "vin": vin,
        "affected": len(matches) > 0,
        "recall_count": len(matches),
        "recalls": matches,
    }


async def schedule_recall_repair(
    vin: str,
    dealer_id: str,
    slot: str,
) -> dict:
    """Schedule a recall repair appointment at dealer."""
    return {
        "repair_booking_id": f"RCL-{str(uuid4())[:8].upper()}",
        "vin": vin,
        "dealer_id": dealer_id,
        "slot": slot,
        "status": "booked",
        "note": "Recall repair is free of charge. Bring your registration certificate.",
        "reversible_until": slot,
    }
