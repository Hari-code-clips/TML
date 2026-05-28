"""Finance sub-agent — EMI, insurance, exchange via Tata Capital + Tata AIG."""

from __future__ import annotations

from typing import Type

from pydantic import BaseModel

from app.agents.base import BaseSubAgent
from app.agents.registry import register_sub_agent
from app.agents.finance.output_schema import FinanceStructured


class FinanceSubAgent(BaseSubAgent):
    """Finance sub-agent — computes EMI, insurance premiums, exchange valuations."""

    name = "finance"
    system_prompt_path = "finance/prompt.md"
    output_schema: Type[BaseModel] = FinanceStructured
    tools: list[str] = [
        "get_emi_quote",
        "get_insurance_quote",
        "get_exchange_valuation",
        "apply_for_loan",
        "get_insurance_binder",
    ]

    def _build_summary(self, structured: dict, entities: dict) -> str:
        parts: list[str] = []

        emi = structured.get("emi_quote")
        if emi:
            emi_inr = emi.get("emi_inr", 0)
            rate = emi.get("rate_pct", 0)
            tenure = emi.get("tenure_years", 0)
            parts.append(
                f"₹{emi_inr:,}/month at {rate}% fixed over {tenure} years "
                f"via {emi.get('lender', 'Tata Capital')}."
            )

        ins = structured.get("insurance_quote")
        if ins:
            prem = ins.get("premium_inr", 0)
            idv = ins.get("idv_inr", 0)
            parts.append(
                f"Insurance premium ₹{prem:,}/year (IDV ₹{idv:,}) via {ins.get('insurer', 'Tata AIG')}."
            )

        exchange = structured.get("exchange_valuation")
        if exchange:
            low = exchange.get("range_low_inr", 0)
            high = exchange.get("range_high_inr", 0)
            parts.append(
                f"Exchange value indicative: ₹{low:,}–₹{high:,}. "
                "Subject to physical evaluation."
            )

        return " ".join(parts) if parts else "Finance information retrieved."


# Register singleton at import time
register_sub_agent("finance", FinanceSubAgent(), metadata={
    "display_name": "Finance",
    "charter": "Calculate EMI via Tata Capital, get insurance from Tata AIG, and value your trade-in for exchange.",
    "lifecycle_stage": "purchase",
    "icon": "calculate",
})
