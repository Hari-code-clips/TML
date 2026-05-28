"""Roadside sub-agent — emergency assistance via Tata RSA 1800 209 8282."""

from __future__ import annotations

from typing import Type

from pydantic import BaseModel

from app.agents.base import BaseSubAgent
from app.agents.registry import register_sub_agent
from app.agents.roadside.output_schema import RoadsideStructured


class RoadsideSubAgent(BaseSubAgent):
    """Roadside — safety-first emergency dispatch with gated RSA dispatch."""

    name = "roadside"
    system_prompt_path = "roadside/prompt.md"
    output_schema: Type[BaseModel] = RoadsideStructured
    tools: list[str] = [
        "get_nearest_service_van",
        "dispatch_rsa",
        "cancel_rsa_dispatch",
        "reverse_geocode",
        "get_static_map",
    ]

    def _build_summary(self, structured: dict, entities: dict) -> str:
        helpline = structured.get("helpline", "1800 209 8282")
        parts: list[str] = []

        van = structured.get("nearest_van")
        if van:
            parts.append(
                f"Nearest service van is {van.get('eta_minutes', '?')} min away "
                f"({van.get('distance_km', '?')} km). "
                f"Technician: {van.get('technician_name', 'On the way')}."
            )

        dispatch = structured.get("dispatch")
        if dispatch:
            parts.append(
                f"Dispatch confirmed: {dispatch.get('dispatch_id', '')}. "
                f"Reversible within 10 minutes."
            )
        else:
            parts.append("Awaiting your confirmation to dispatch roadside assistance.")

        parts.append(f"Helpline: {helpline} (toll-free, 24x7).")

        return " ".join(parts)


# Register singleton at import time
register_sub_agent("roadside", RoadsideSubAgent(), metadata={
    "display_name": "Roadside",
    "charter": "Emergency RSA dispatch, tyre burst, breakdown assistance — 24/7 within 30 minutes.",
    "lifecycle_stage": "owner",
    "icon": "emergency",
})
