"""Lifestyle Match tools — heuristic scoring of the Tata catalog against a profile.

Registered at import time.
"""

from __future__ import annotations

from pydantic import BaseModel, ConfigDict

from app.tools.registry import ReversibilityTag, Tool, register_tool


# ---------------------------------------------------------------------------
# Model metadata for scoring (powertrain, segment, boot, body style)
# ---------------------------------------------------------------------------

_CATALOG_META: dict[str, dict] = {
    "tiago_ice":   {"powertrain": "ICE",    "segment": "hatchback",   "family_cap": 4, "compact": True,  "base_price": 600_000},
    "tiago_ev":    {"powertrain": "EV",     "segment": "hatchback",   "family_cap": 4, "compact": True,  "base_price": 850_000},
    "tigor_ice":   {"powertrain": "ICE",    "segment": "sedan",       "family_cap": 5, "compact": True,  "base_price": 750_000},
    "tigor_ev":    {"powertrain": "EV",     "segment": "sedan",       "family_cap": 5, "compact": True,  "base_price": 1_300_000},
    "altroz":      {"powertrain": "ICE",    "segment": "premium_hatch","family_cap": 5, "compact": True,  "base_price": 800_000},
    "punch_ice":   {"powertrain": "ICE",    "segment": "micro_suv",   "family_cap": 5, "compact": True,  "base_price": 700_000},
    "punch_ev":    {"powertrain": "EV",     "segment": "micro_suv",   "family_cap": 5, "compact": True,  "base_price": 1_000_000},
    "nexon_ice":   {"powertrain": "ICE",    "segment": "compact_suv", "family_cap": 5, "compact": False, "base_price": 900_000},
    "nexon_ev":    {"powertrain": "EV",     "segment": "compact_suv", "family_cap": 5, "compact": False, "base_price": 1_600_000},
    "curvv_ice":   {"powertrain": "ICE",    "segment": "coupe_suv",   "family_cap": 5, "compact": False, "base_price": 1_100_000},
    "curvv_ev":    {"powertrain": "EV",     "segment": "coupe_suv",   "family_cap": 5, "compact": False, "base_price": 1_700_000},
    "harrier_ice": {"powertrain": "ICE",    "segment": "midsize_suv", "family_cap": 5, "compact": False, "base_price": 1_600_000},
    "harrier_ev":  {"powertrain": "EV",     "segment": "midsize_suv", "family_cap": 5, "compact": False, "base_price": 2_400_000},
    "safari":      {"powertrain": "ICE",    "segment": "3row_suv",    "family_cap": 7, "compact": False, "base_price": 1_700_000},
    "sierra":      {"powertrain": "ICE",    "segment": "suv",         "family_cap": 5, "compact": False, "base_price": 1_500_000},
    "xpres":       {"powertrain": "ICE",    "segment": "fleet_sedan", "family_cap": 5, "compact": True,  "base_price": 650_000},
}


def _score_model(model_id: str, profile: dict) -> float:
    """Compute a 0.0–1.0 score for a model against a lifestyle profile."""
    meta = _CATALOG_META.get(model_id)
    if not meta:
        return 0.0

    budget_inr: int = profile.get("budget_inr", 2_000_000)
    commute_km: float = profile.get("commute_km", 20)
    family_size: int = profile.get("family_size", 2)
    parking_type: str = profile.get("parking_type", "open")
    hobbies: str = profile.get("hobbies", "city")

    score = 0.0

    # Budget fit (40% weight)
    base_price = meta["base_price"]
    if base_price <= budget_inr * 0.85:
        budget_score = 1.0
    elif base_price <= budget_inr:
        budget_score = 0.7
    elif base_price <= budget_inr * 1.10:
        budget_score = 0.3
    else:
        budget_score = 0.0
    score += 0.40 * budget_score

    # Powertrain fit (25% weight)
    is_ev = meta["powertrain"] == "EV"
    highway_hobbies = any(k in hobbies.lower() for k in ["highway", "adventure", "road trip"])
    if is_ev and commute_km >= 30 and not highway_hobbies:
        powertrain_score = 1.0
    elif is_ev and commute_km >= 30:
        powertrain_score = 0.7
    elif not is_ev and (commute_km < 30 or highway_hobbies):
        powertrain_score = 0.9
    elif is_ev:
        powertrain_score = 0.5
    else:
        powertrain_score = 0.6
    score += 0.25 * powertrain_score

    # Family size fit (20% weight)
    cap = meta["family_cap"]
    if family_size <= cap:
        if family_size >= 6 and cap >= 7:
            family_score = 1.0
        elif family_size >= 5 and cap >= 5:
            family_score = 0.9
        elif family_size <= 2 and meta.get("compact"):
            family_score = 1.0
        elif family_size <= 4:
            family_score = 0.8
        else:
            family_score = 0.6
    else:
        family_score = 0.0  # can't fit the family
    score += 0.20 * family_score

    # Parking fit (15% weight)
    compact = meta["compact"]
    parking_lower = parking_type.lower()
    if "basement" in parking_lower or "multi" in parking_lower:
        parking_score = 1.0 if compact else 0.5
    elif "stilt" in parking_lower:
        parking_score = 0.9 if compact else 0.7
    else:  # open plot — flexible
        parking_score = 1.0
    score += 0.15 * parking_score

    return round(min(1.0, score), 3)


def _fit_reason(model_id: str, profile: dict, score: float) -> str:
    """Generate a one-sentence fit reason."""
    meta = _CATALOG_META.get(model_id, {})
    commute_km = profile.get("commute_km", 20)
    family_size = profile.get("family_size", 2)
    parking_type = profile.get("parking_type", "open")

    reasons = []
    if meta.get("powertrain") == "EV" and commute_km >= 30:
        reasons.append(f"handles your {commute_km} km daily commute on a single overnight charge")
    if family_size >= 5 and meta.get("family_cap", 0) >= 5:
        reasons.append("comfortably seats your family")
    if meta.get("compact") and "basement" in parking_type.lower():
        reasons.append("fits easily in your basement parking")
    if not reasons:
        reasons.append(f"fits within your budget at a {int(score*100)}% overall match")

    return " and ".join(reasons[:2]).capitalize() + "."


# ---------------------------------------------------------------------------
# Parameter model
# ---------------------------------------------------------------------------


class ScoreLifestyleMatchParams(BaseModel):
    model_config = ConfigDict(extra="forbid")
    profile_summary: dict


# ---------------------------------------------------------------------------
# Handler
# ---------------------------------------------------------------------------


async def _handle_score_lifestyle_match(profile_summary: dict) -> dict:
    """Score all 16 Tata models against the profile and return sorted list."""
    scored: list[dict] = []
    for model_id in _CATALOG_META:
        score = _score_model(model_id, profile_summary)
        if score > 0:
            scored.append({
                "model_id": model_id,
                "score": score,
                "fit_reason": _fit_reason(model_id, profile_summary, score),
                "base_price_inr": _CATALOG_META[model_id]["base_price"],
                "powertrain": _CATALOG_META[model_id]["powertrain"],
            })

    scored.sort(key=lambda x: x["score"], reverse=True)
    return {"ranked": scored[:5]}  # return top 5; agent picks top 3


# ---------------------------------------------------------------------------
# Tool registration
# ---------------------------------------------------------------------------

register_tool(Tool(
    name="score_lifestyle_match",
    description=(
        "Score all 16 Tata models against a lifestyle profile summary "
        "(commute_km, family_size, parking_type, hobbies, budget_inr) "
        "and return a ranked list. Budget fit is highest weight (40%)."
    ),
    parameters=ScoreLifestyleMatchParams,
    reversibility=ReversibilityTag.READ_ONLY,
    handler=_handle_score_lifestyle_match,
    owner_agent="lifestyle_match",
))
