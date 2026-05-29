"""Sales sub-agent tools — registered at import time.

All tools read catalog data from DB (model_catalog table) with automatic
fallback to data/catalog_seed.json when the DB is empty or unavailable.
This lets tests and local dev run without a live Postgres instance.

Tools registered:
  get_models, get_variant, compare_models, get_on_road_price,
  get_360_images, book_test_drive, reserve_vehicle
"""

from __future__ import annotations

import json
import os
from datetime import datetime, timedelta, timezone
from functools import lru_cache
from typing import Any
from uuid import uuid4

from pydantic import BaseModel, ConfigDict

from app.tools.registry import (
    ReversibilityTag,
    Tool,
    register_tool,
)

# ---------------------------------------------------------------------------
# Seed data fallback
# ---------------------------------------------------------------------------

_SEED_PATH = os.path.join(
    os.path.dirname(__file__),
    "..",
    "..",
    "..",
    "data",
    "catalog_seed.json",
)


@lru_cache(maxsize=1)
def _load_catalog_from_seed() -> list[dict]:
    """Read data/catalog_seed.json once and return the models list (cached)."""
    path = os.path.abspath(_SEED_PATH)
    with open(path) as fh:
        data = json.load(fh)
    return data["models"]


async def _fetch_models_from_db() -> list[dict]:
    """Query model_catalog from Postgres. Returns [] on any error."""
    try:
        from sqlalchemy import select

        from app.db.models import ModelCatalog
        from app.db.session import AsyncSessionLocal

        async with AsyncSessionLocal() as session:
            result = await session.execute(select(ModelCatalog))
            rows = result.scalars().all()
            if not rows:
                return []
            return [
                {
                    "id": r.id,
                    "display_name": r.display_name,
                    "tagline": r.tagline,
                    "body_style": r.body_style,
                    "segment": r.segment,
                    "powertrain": r.powertrain,
                    "starting_price_inr": r.starting_price_inr,
                    "hero_image_key": r.hero_image_key,
                    "battery_kwh_options": r.battery_kwh_options,
                    "claimed_range_km": r.claimed_range_km,
                    "variants": r.variants,
                }
                for r in rows
            ]
    except Exception:
        return []


async def _get_catalog() -> list[dict]:
    """Return catalog from DB; fall back to seed JSON if DB is empty/unavailable."""
    rows = await _fetch_models_from_db()
    if rows:
        return rows
    return _load_catalog_from_seed()


def _model_to_response(m: dict) -> dict:
    """Normalise a catalog row dict for API responses."""
    return {
        "id": m.get("id"),
        "display_name": m.get("display_name"),
        "tagline": m.get("tagline"),
        "segment": m.get("segment"),
        "powertrain": m.get("powertrain"),
        "body_style": m.get("body_style"),
        "starting_price_inr": m.get("starting_price_inr"),
        "hero_image_key": m.get("hero_image_key"),
        "claimed_range_km": m.get("claimed_range_km"),
        "battery_kwh_options": m.get("battery_kwh_options"),
        "variants": m.get("variants"),
    }


# ---------------------------------------------------------------------------
# RTO rates per city (% of ex-showroom)
# ---------------------------------------------------------------------------

_RTO_RATE: dict[str, float] = {
    "bengaluru": 0.14,
    "bangalore": 0.14,
    "hyderabad": 0.12,
    "mumbai": 0.13,
    "delhi": 0.10,
    "delhi-ncr": 0.10,
    "ncr": 0.10,
}
_DEFAULT_RTO_RATE = 0.11
_INSURANCE_HANDLING_RATE = 0.05  # 5% of ex-showroom
_VARIANT_PREMIUM_STEP_INR = 50_000  # each variant index adds ₹50k


def _ex_showroom(model: dict, variant: str | None) -> int:
    base = model.get("starting_price_inr") or 0
    variants: list[str] = model.get("variants") or []
    if variant and variant in variants:
        idx = variants.index(variant)
    elif variant:
        idx = 1  # unknown variant treated as index 1
    else:
        idx = 0
    return base + idx * _VARIANT_PREMIUM_STEP_INR


def _rto_rate_for_city(city: str) -> float:
    return _RTO_RATE.get(city.strip().lower(), _DEFAULT_RTO_RATE)


# ---------------------------------------------------------------------------
# Parameter models
# ---------------------------------------------------------------------------


class GetModelsParams(BaseModel):
    model_config = ConfigDict(extra="forbid")
    filters: dict[str, Any] | None = None


class GetVariantParams(BaseModel):
    model_config = ConfigDict(extra="forbid")
    model_id: str
    variant: str | None = None


class CompareModelsParams(BaseModel):
    model_config = ConfigDict(extra="forbid")
    model_ids: list[str]


class GetOnRoadPriceParams(BaseModel):
    model_config = ConfigDict(extra="forbid")
    model_id: str
    variant: str | None = None
    city: str
    customer_id: str | None = None


class Get360ImagesParams(BaseModel):
    model_config = ConfigDict(extra="forbid")
    model_id: str
    variant: str | None = None
    color: str | None = None


class BookTestDriveParams(BaseModel):
    model_config = ConfigDict(extra="forbid")
    model_id: str
    variant: str | None = None
    dealer_id: str
    slot: str            # ISO datetime
    customer_phone: str


class ReserveVehicleParams(BaseModel):
    model_config = ConfigDict(extra="forbid")
    model_id: str
    variant: str | None = None
    color: str | None = None
    city: str
    customer_phone: str
    deposit_inr: int


class HandoffToDealerParams(BaseModel):
    """Warm-handoff to a Tata Motors dealer with a scored, audited lead bundle."""

    model_config = ConfigDict(extra="forbid")
    model_id: str
    city: str
    customer_phone: str
    customer_name: str = ""
    # `intents_seen`: list of canonical intent names the customer hit this session.
    # `tools_run`:    list of tool names invoked this session.
    # The handler computes lead_score from these signals — no LLM-supplied score.
    intents_seen: list[str] = []
    tools_run: list[str] = []
    favored_color: str | None = None
    notes: str = ""


# ---------------------------------------------------------------------------
# Handlers
# ---------------------------------------------------------------------------


async def _handle_get_models(filters: dict[str, Any] | None = None) -> dict:
    """Return catalog filtered by optional segment/powertrain/max_price/body_style."""
    catalog = await _get_catalog()
    models = catalog

    if filters:
        if "segment" in filters:
            models = [m for m in models if m.get("segment") == filters["segment"]]
        if "powertrain" in filters:
            models = [m for m in models if m.get("powertrain") == filters["powertrain"]]
        if "max_price_inr" in filters:
            models = [
                m for m in models
                if (m.get("starting_price_inr") or 0) <= filters["max_price_inr"]
            ]
        if "body_style" in filters:
            models = [m for m in models if m.get("body_style") == filters["body_style"]]

    return {"models": [_model_to_response(m) for m in models]}


async def _handle_get_variant(model_id: str, variant: str | None = None) -> dict:
    """Return variant details for a model."""
    catalog = await _get_catalog()
    model = next((m for m in catalog if m.get("id") == model_id), None)
    if model is None:
        return {"error": f"Model '{model_id}' not found", "model_id": model_id}

    variants: list[str] = model.get("variants") or ["Standard"]

    # Build specs from catalog fields
    specs: dict[str, Any] = {}
    if model.get("powertrain") == "EV":
        specs["powertrain"] = "Electric"
        if model.get("battery_kwh_options"):
            specs["battery_kwh_options"] = model["battery_kwh_options"]
        if model.get("claimed_range_km"):
            claimed = model["claimed_range_km"]
            specs["claimed_range_km"] = claimed[-1] if isinstance(claimed, list) else claimed
    else:
        specs["powertrain"] = model.get("powertrain", "ICE")

    specs["body_style"] = model.get("body_style")
    specs["segment"] = model.get("segment")

    # If a specific variant requested, focus battery/range to that variant
    claimed_range = None
    battery_kwh = None
    if model.get("powertrain") == "EV":
        ranges = model.get("claimed_range_km") or []
        options = model.get("battery_kwh_options") or []
        if variant and variants:
            idx = variants.index(variant) if variant in variants else 0
            idx = min(idx, len(ranges) - 1)
            claimed_range = ranges[idx] if ranges else None
            battery_kwh = options[min(idx, len(options) - 1)] if options else None
        else:
            claimed_range = ranges[-1] if ranges else None
            battery_kwh = options[-1] if options else None

    return {
        "model_id": model_id,
        "display_name": model.get("display_name"),
        "variants": variants,
        "specs": specs,
        "starting_price_inr": model.get("starting_price_inr"),
        "claimed_range_km": claimed_range,
        "battery_kwh": battery_kwh,
    }


async def _handle_compare_models(model_ids: list[str]) -> dict:
    """Side-by-side comparison for up to 3 models."""
    if len(model_ids) > 3:
        model_ids = model_ids[:3]

    catalog = await _get_catalog()
    models = [next((m for m in catalog if m.get("id") == mid), None) for mid in model_ids]
    found = [m for m in models if m is not None]

    attributes = ["segment", "powertrain", "starting_price_inr", "claimed_range_km", "body_style"]
    rows = []
    for attr in attributes:
        values = []
        for m in found:
            v = m.get(attr)
            if isinstance(v, list):
                v = f"{v[0]}-{v[-1]}" if len(v) > 1 else str(v[0])
            elif v is None:
                v = "N/A"
            values.append(str(v))
        rows.append({"attribute": attr, "values": values})

    return {
        "model_ids": model_ids,
        "models": [_model_to_response(m) for m in found],
        "rows": rows,
    }


async def _handle_get_on_road_price(
    model_id: str,
    variant: str | None = None,
    city: str = "Bengaluru",
    customer_id: str | None = None,
) -> dict:
    """Compute on-road price for a model/variant in a city."""
    from app.utils.plus_check import get_customer_plus_tier
    from app.adapters.concierge_plus import _DISCOUNT

    catalog = await _get_catalog()
    model = next((m for m in catalog if m.get("id") == model_id), None)
    if model is None:
        return {"error": f"Model '{model_id}' not found", "model_id": model_id}

    ex_showroom = _ex_showroom(model, variant)
    rto_rate = _rto_rate_for_city(city)
    rto_inr = round(ex_showroom * rto_rate)
    insurance_handling = round(ex_showroom * _INSURANCE_HANDLING_RATE)
    on_road = ex_showroom + rto_inr + insurance_handling

    result: dict[str, Any] = {
        "model_id": model_id,
        "display_name": model.get("display_name"),
        "variant": variant or "Base",
        "city": city,
        "ex_showroom_inr": ex_showroom,
        "rto_inr": rto_inr,
        "insurance_handling_inr": insurance_handling,
        "on_road_inr": on_road,
    }

    # Concierge Plus service discount note
    tier = await get_customer_plus_tier(customer_id)
    if tier:
        discount_pct = _DISCOUNT.get(tier, 0)
        if discount_pct:
            result["plus_tier"] = tier
            result["plus_service_discount_pct"] = discount_pct
            result["plus_benefit_note"] = (
                f"As a Plus {tier.title()} member, you receive {discount_pct}% off "
                f"authorised service bills. On a typical ₹15,000 service you save "
                f"₹{15000 * discount_pct // 100:,}."
            )

    return result


async def _handle_get_360_images(
    model_id: str,
    variant: str | None = None,
    color: str | None = None,
) -> dict:
    """Return Scene7 360° image frame keys for a model."""
    catalog = await _get_catalog()
    model = next((m for m in catalog if m.get("id") == model_id), None)
    hero_key = model.get("hero_image_key", model_id) if model else model_id

    frames = [f"{hero_key}-{i:02d}" for i in range(36)]

    return {
        "model_id": model_id,
        "variant": variant,
        "color": color,
        "scene7_base": "https://s7ap1.scene7.com/is/image/tatamotors",
        "frames": frames,
        "frame_count": 36,
    }


async def _handle_book_test_drive(
    model_id: str,
    variant: str | None = None,
    dealer_id: str = "",
    slot: str = "",
    customer_phone: str = "",
) -> dict:
    """Book a test drive. Reversible up to 24h before slot."""
    try:
        slot_dt = datetime.fromisoformat(slot.replace("Z", "+00:00"))
        reversible_until = (slot_dt - timedelta(hours=24)).isoformat()
    except ValueError:
        reversible_until = slot

    return {
        "booking_id": str(uuid4()),
        "model_id": model_id,
        "variant": variant or "Base",
        "dealer_id": dealer_id,
        "slot": slot,
        "customer_phone": customer_phone,
        "status": "booked",
        "reversible_until": reversible_until,
    }


async def _handle_reserve_vehicle(
    model_id: str,
    variant: str | None = None,
    color: str | None = None,
    city: str = "",
    customer_phone: str = "",
    deposit_inr: int = 0,
) -> dict:
    """Reserve a vehicle (gated — caller must provide confirmation token)."""
    return {
        "reservation_id": str(uuid4()),
        "model_id": model_id,
        "variant": variant or "Base",
        "color": color,
        "city": city,
        "customer_phone": customer_phone,
        "deposit_inr": deposit_inr,
        "status": "reserved",
    }


# ---------------------------------------------------------------------------
# Warm dealer handoff — the revenue-story tool
# ---------------------------------------------------------------------------

# Signal weights for lead_score. Higher = stronger purchase intent.
_TOOL_WEIGHTS: dict[str, int] = {
    "reserve_vehicle":         30,
    "book_test_drive":         25,
    "apply_for_loan":          25,
    "get_emi_quote":           15,
    "get_insurance_quote":     15,
    "get_exchange_valuation":  15,
    "draft_subscription_contract": 15,
    "compare_models":          10,
    "get_on_road_price":       10,
    "score_lifestyle_match":   10,
    "get_variant":              5,
}

_INTENT_WEIGHTS: dict[str, int] = {
    "reserve_vehicle":          15,
    "book_test_drive":          15,
    "get_emi":                  10,
    "get_insurance":            10,
    "exchange_car":             10,
    "compare_models":            5,
    "configure_variant":         5,
}

_DEALER_DIRECTORY: list[dict] = [
    # Mirrors the service-centre fixture so the lead lands in a city the
    # customer actually said. Each entry has a (mocked) sales lead + SLA.
    {"id": "DLR-HYD-01", "name": "Tata Motors — Tolichowki", "city": "Hyderabad",  "phone": "+91 40 4500 0001", "sales_lead": "Anika Reddy",  "sla_hours": 4},
    {"id": "DLR-HYD-02", "name": "Tata Motors — Gachibowli", "city": "Hyderabad",  "phone": "+91 40 4500 0002", "sales_lead": "Vikram Iyer",  "sla_hours": 4},
    {"id": "DLR-BLR-01", "name": "Tata Motors — Whitefield", "city": "Bengaluru",  "phone": "+91 80 4500 0003", "sales_lead": "Priya Menon",  "sla_hours": 4},
    {"id": "DLR-BLR-02", "name": "Tata Motors — Koramangala","city": "Bengaluru",  "phone": "+91 80 4500 0004", "sales_lead": "Karthik Rao",  "sla_hours": 4},
    {"id": "DLR-MUM-01", "name": "Tata Motors — Andheri",    "city": "Mumbai",     "phone": "+91 22 4500 0005", "sales_lead": "Neha Shah",    "sla_hours": 4},
    {"id": "DLR-DEL-01", "name": "Tata Motors — Gurugram",   "city": "Delhi-NCR",  "phone": "+91 11 4500 0006", "sales_lead": "Rohit Khanna", "sla_hours": 4},
    {"id": "DLR-PUN-01", "name": "Tata Motors — Kothrud",    "city": "Pune",       "phone": "+91 20 4500 0007", "sales_lead": "Mehul Joshi",  "sla_hours": 4},
]


def _compute_lead_score(
    intents_seen: list[str],
    tools_run: list[str],
    has_customer: bool,
) -> tuple[int, list[dict]]:
    """Compute a 0-100 lead score plus a transparent contributing-signals list."""
    breakdown: list[dict] = []
    score = 20 if has_customer else 10
    breakdown.append({"signal": "baseline", "weight": score})

    # Deduplicate so repeated tool calls don't pile up score artificially.
    for tool in dict.fromkeys(tools_run):
        w = _TOOL_WEIGHTS.get(tool)
        if w:
            score += w
            breakdown.append({"signal": f"tool:{tool}", "weight": w})

    for intent in dict.fromkeys(intents_seen):
        w = _INTENT_WEIGHTS.get(intent)
        if w:
            score += w
            breakdown.append({"signal": f"intent:{intent}", "weight": w})

    engagement_bonus = 0
    if len(tools_run) >= 10:
        engagement_bonus = 20
    elif len(tools_run) >= 5:
        engagement_bonus = 10
    if engagement_bonus:
        score += engagement_bonus
        breakdown.append({"signal": "engagement_depth", "weight": engagement_bonus})

    return min(100, max(0, score)), breakdown


def _select_dealer(city: str) -> dict:
    """Pick the best-fit dealer for a city, falling back to first dealer."""
    needle = city.strip().lower()
    if not needle:
        return _DEALER_DIRECTORY[0]
    for d in _DEALER_DIRECTORY:
        if needle in d["city"].lower() or d["city"].lower() in needle:
            return d
    return _DEALER_DIRECTORY[0]


async def _handle_handoff_to_dealer(
    model_id: str,
    city: str,
    customer_phone: str,
    customer_name: str = "",
    intents_seen: list[str] | None = None,
    tools_run: list[str] | None = None,
    favored_color: str | None = None,
    notes: str = "",
) -> dict:
    """Warm-handoff a qualified lead to a Tata dealer.

    GATED — the customer must explicitly confirm because this releases their
    contact details and a transcript summary to a dealership.
    """
    intents = intents_seen or []
    tools = tools_run or []
    has_customer = bool(customer_phone)

    score, breakdown = _compute_lead_score(intents, tools, has_customer)
    dealer = _select_dealer(city)

    # Tier classification — pure UI hint for the visual payload.
    if score >= 80:
        tier = "hot"
    elif score >= 50:
        tier = "warm"
    else:
        tier = "cold"

    # Catalog lookup for model display name (best-effort).
    display_name = model_id
    try:
        catalog = await _get_catalog()
        m = next((c for c in catalog if c.get("id") == model_id), None)
        if m:
            display_name = m.get("display_name", model_id)
    except Exception:
        pass

    handoff_id = f"HOFF-{datetime.now(timezone.utc).strftime('%Y%m%d')}-{uuid4().hex[:6].upper()}"
    now = datetime.now(timezone.utc)
    callback_by = (now + timedelta(hours=dealer["sla_hours"])).isoformat()

    return {
        "handoff_id": handoff_id,
        "status": "dispatched",
        "lead_score": score,
        "lead_tier": tier,
        "score_breakdown": breakdown,
        "customer": {
            "name": customer_name or "Anonymous prospect",
            "phone": customer_phone,
        },
        "favored_model": {
            "model_id": model_id,
            "display_name": display_name,
            "color": favored_color,
        },
        "dealer": dealer,
        "callback_by": callback_by,
        "sla_hours": dealer["sla_hours"],
        "notes": notes,
        "audit_event_type": "handoff.dispatched",
        # Reversibility window — dealer hasn't been notified yet during this window.
        "reversible_until": (now + timedelta(minutes=10)).isoformat(),
    }


# ---------------------------------------------------------------------------
# Tool registration (runs at import time)
# ---------------------------------------------------------------------------

register_tool(Tool(
    name="get_models",
    description="Return the Tata Motors catalog filtered by segment, powertrain, max price, or body style.",
    parameters=GetModelsParams,
    reversibility=ReversibilityTag.READ_ONLY,
    handler=_handle_get_models,
    owner_agent="sales",
))

register_tool(Tool(
    name="get_variant",
    description="Return variants, features, and specs for a specific Tata model.",
    parameters=GetVariantParams,
    reversibility=ReversibilityTag.READ_ONLY,
    handler=_handle_get_variant,
    owner_agent="sales",
))

register_tool(Tool(
    name="compare_models",
    description="Side-by-side spec and price comparison for up to 3 Tata models.",
    parameters=CompareModelsParams,
    reversibility=ReversibilityTag.READ_ONLY,
    handler=_handle_compare_models,
    owner_agent="sales",
))

register_tool(Tool(
    name="get_on_road_price",
    description="Compute ex-showroom + RTO + insurance/handling on-road price for a city.",
    parameters=GetOnRoadPriceParams,
    reversibility=ReversibilityTag.READ_ONLY,
    handler=_handle_get_on_road_price,
    owner_agent="sales",
))

register_tool(Tool(
    name="get_360_images",
    description="Return Scene7 360° image sequence keys for a model/color.",
    parameters=Get360ImagesParams,
    reversibility=ReversibilityTag.READ_ONLY,
    handler=_handle_get_360_images,
    owner_agent="sales",
))

register_tool(Tool(
    name="book_test_drive",
    description="Book a test drive at a dealer. Reversible up to 24h before the slot.",
    parameters=BookTestDriveParams,
    reversibility=ReversibilityTag.REVERSIBLE,
    handler=_handle_book_test_drive,
    owner_agent="sales",
))

register_tool(Tool(
    name="reserve_vehicle",
    description="Reserve a vehicle with a deposit. Requires explicit customer confirmation (gated).",
    parameters=ReserveVehicleParams,
    reversibility=ReversibilityTag.GATED,
    handler=_handle_reserve_vehicle,
    owner_agent="sales",
))

register_tool(Tool(
    name="handoff_to_dealer",
    description=(
        "Warm-handoff a qualified lead to the nearest Tata dealer. Computes a "
        "0-100 lead_score from the customer's intents + tools-run signals, "
        "selects a dealer for the city, and returns a handoff bundle (dealer, "
        "salesperson, callback SLA, score, breakdown). Gated — releases the "
        "customer's contact details and transcript notes, so requires explicit "
        "user confirmation."
    ),
    parameters=HandoffToDealerParams,
    reversibility=ReversibilityTag.GATED,
    handler=_handle_handoff_to_dealer,
    owner_agent="sales",
))
