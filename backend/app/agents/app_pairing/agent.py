"""App Pairing sub-agent."""

from __future__ import annotations

from typing import Type

from pydantic import BaseModel

from app.agents.base import BaseSubAgent
from app.agents.registry import register_sub_agent
from app.agents.app_pairing.output_schema import AppPairingStructured


class AppPairingSubAgent(BaseSubAgent):
    """Walks customers through iRA Connected app vehicle linking."""

    name = "app_pairing"
    system_prompt_path = "app_pairing/prompt.md"
    output_schema: Type[BaseModel] = AppPairingStructured
    tools: list[str] = ["send_app_pairing_link"]

    def _build_summary(self, structured: dict, entities: dict) -> str:
        vin = structured.get("vin", "")
        link = structured.get("pairing_link", "")
        if link:
            return (
                f"iRA pairing link generated for VIN {vin}. "
                "Open the link or scan the QR code in the iRA Connected app. Link expires in 30 minutes."
            )
        return "Please download the iRA Connected app and I'll help you pair your vehicle."


register_sub_agent("app_pairing", AppPairingSubAgent(), metadata={
    "display_name": "App Pairing",
    "charter": "Step-by-step iRA Connected app pairing and vehicle connectivity troubleshooting.",
    "lifecycle_stage": "owner",
    "icon": "smartphone",
})
