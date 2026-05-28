"""EV Advisor sub-agent — range, charging, trip planning, TCO via Tata Power EZ."""

from __future__ import annotations

from typing import Type

from pydantic import BaseModel

from app.agents.base import BaseSubAgent
from app.agents.registry import register_sub_agent
from app.agents.ev_advisor.output_schema import EvAdvisorStructured


class EvAdvisorSubAgent(BaseSubAgent):
    """EV Advisor — range questions, trip planning, charger lookup, TCO comparisons."""

    name = "ev_advisor"
    system_prompt_path = "ev_advisor/prompt.md"
    output_schema: Type[BaseModel] = EvAdvisorStructured
    tools: list[str] = [
        "get_charging_stations",
        "plan_ev_trip",
        "get_battery_health",
        "get_tco_comparison",
        "reserve_charger",
        "get_static_map",
        "get_route_polyline",
    ]

    def _build_summary(self, structured: dict, entities: dict) -> str:
        parts: list[str] = []

        trip = structured.get("trip_plan")
        if trip:
            origin = trip.get("origin", "")
            dest = trip.get("destination", "")
            dist = trip.get("distance_km", 0)
            stops = trip.get("stops", [])
            total_hr = trip.get("total_trip_hr", 0)
            if trip.get("map_unavailable"):
                parts.append("Map view is temporarily unavailable; the stop details are accurate.")
            parts.append(
                f"{origin} to {dest} is {dist} km, "
                f"with {len(stops)} charging stop(s). Total trip time ~{total_hr}h."
            )

        stations = structured.get("charging_stations")
        if stations and not trip:
            n = len(stations) if isinstance(stations, list) else 0
            parts.append(f"Found {n} charging stations nearby.")

        tco = structured.get("tco")
        if tco:
            savings = tco.get("lifetime_savings_inr", 0)
            years = tco.get("years", 0)
            parts.append(
                f"Over {years} years, the EV saves approximately ₹{savings:,} vs the ICE alternative."
            )

        batt = structured.get("battery_health")
        if batt:
            soh = batt.get("soh_pct", 0)
            parts.append(f"Battery health: {soh}% state of health.")

        return " ".join(parts) if parts else "EV Advisor information retrieved."


# Register singleton at import time
register_sub_agent("ev_advisor", EvAdvisorSubAgent(), metadata={
    "display_name": "EV Advisor",
    "charter": "Check real-world range, plan EV trips, find Tata Power chargers, and compare EV vs ICE TCO.",
    "lifecycle_stage": "research",
    "icon": "electric_car",
})
