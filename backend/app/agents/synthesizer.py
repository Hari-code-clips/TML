"""Synthesizer node — composes one coherent reply from sub-agent outputs."""

from __future__ import annotations

import json
import time
from pathlib import Path

from app.audit import logger as audit
from app.graphs.state import ConciergeState, SynthesizerOutput, VisualPayload


_PROMPT_PATH = Path(__file__).parent / "prompts" / "synthesizer.md"


def _load_prompt() -> str:
    if _PROMPT_PATH.exists():
        return _PROMPT_PATH.read_text(encoding="utf-8")
    return (
        "You are the voice of the Tata Motors Sales Concierge. "
        "Compose one coherent reply from the sub-agent outputs provided."
    )


def _format_sub_agent_context(state: ConciergeState) -> str:
    """Format sub-agent outputs into a user message for the Synthesizer."""
    user_message = state.get("user_message", "")
    sub_outputs: dict[str, dict] = state.get("sub_agent_outputs", {})

    lines = [f"User message: \"{user_message}\"", "", "Sub-agent outputs:"]
    for agent_name, output in sub_outputs.items():
        summary = output.get("summary", "")
        visual_hint = output.get("visual_hint", "none")
        partial = output.get("partial", False)
        structured = output.get("structured", {})
        lines.append(
            f"- {agent_name}: summary=\"{summary}\", "
            f"visual_hint=\"{visual_hint}\", partial={partial}, "
            f"structured={json.dumps(structured, default=str)[:500]}"
        )

    if not sub_outputs:
        lines.append("- (no sub-agents invoked — smalltalk or out_of_scope)")

    return "\n".join(lines)


def _pick_visual_payload(
    state: ConciergeState,
    synthesizer_result: dict,
) -> dict | None:
    """Pick the best visual payload from sub-agent outputs."""
    # If synthesizer returned a visual_payload, use it
    vp = synthesizer_result.get("visual_payload")
    if vp:
        return vp

    # Otherwise, pick from sub-agent outputs
    sub_outputs: dict[str, dict] = state.get("sub_agent_outputs", {})
    extracted_intents: list[dict] = state.get("extracted_intents", [])

    # Find primary intent's agent
    primary_agent: str | None = None
    from app.graphs.state import INTENT_TO_AGENTS
    for intent in extracted_intents:
        if intent.get("primary"):
            agents = INTENT_TO_AGENTS.get(intent.get("name", ""), [])
            if agents:
                primary_agent = agents[0]
                break

    # Try primary agent first, then any agent with a visual_hint
    candidates = []
    if primary_agent and primary_agent in sub_outputs:
        candidates.append((primary_agent, sub_outputs[primary_agent]))
    for name, output in sub_outputs.items():
        if name != primary_agent:
            candidates.append((name, output))

    for _name, output in candidates:
        hint = output.get("visual_hint")
        if hint:
            structured = output.get("structured", {})
            # For model_card: extract model_id from recommended_models
            data: dict = {}
            if hint == "model_card":
                recs = structured.get("recommended_models", [])
                if recs:
                    rec = recs[0]
                    data = {
                        "model_id": rec.get("model_id", ""),
                        "display_name": rec.get("display_name", ""),
                        "starting_price_inr": rec.get("starting_price_inr", 0),
                        "powertrain": rec.get("powertrain", ""),
                        "segment": rec.get("segment", ""),
                    }
                    # Add price if available
                    price = structured.get("on_road_price")
                    if price:
                        data.update({
                            "on_road_inr": price.get("on_road_inr", 0),
                            "ex_showroom_inr": price.get("ex_showroom_inr", 0),
                            "city": price.get("city", ""),
                        })
                    # Add variant if available
                    variant_info = structured.get("selected_variant")
                    if variant_info:
                        data["variant"] = variant_info.get("variant", "")
                else:
                    data = structured
            elif hint == "model_comparison":
                data = structured
            else:
                data = structured

            return {"type": hint, "data": data, "layout_hint": "right_panel"}

    return None


async def run_synthesizer(state: ConciergeState) -> dict:
    """Synthesizer node — composes one coherent reply."""
    from app.providers import call_llm

    t0 = time.monotonic()
    session_id = state.get("session_id")
    turn_id = state.get("turn_id")

    system_prompt = _load_prompt()
    user_content = _format_sub_agent_context(state)

    # Collect all pending confirmations from sub-agent outputs
    all_pending: list[dict] = []
    for output in state.get("sub_agent_outputs", {}).values():
        all_pending.extend(output.get("pending_confirmations", []))

    llm_response = await call_llm(
        messages=[
            {"role": "system", "content": system_prompt},
            {"role": "user", "content": user_content},
        ],
        tools=None,
        response_schema=SynthesizerOutput,
        temperature=0.5,
        state=dict(state),
    )

    structured = llm_response.structured or {}
    final_message: str = structured.get("final_message", "")
    if not final_message and llm_response.text:
        final_message = llm_response.text

    # Fall back to summarizing sub-agent outputs if empty
    if not final_message:
        sub_outputs = state.get("sub_agent_outputs", {})
        if sub_outputs:
            summaries = [
                o.get("summary", "") for o in sub_outputs.values() if o.get("summary")
            ]
            final_message = " ".join(summaries) if summaries else "How can I help you further?"
        else:
            final_message = (
                "Hello! I'm your Tata Motors concierge. "
                "I can help you explore our lineup, configure a variant, "
                "get on-road prices, or book a test drive. What would you like to know?"
            )

    # Pick visual payload
    visual_payload = _pick_visual_payload(state, structured)

    latency_ms = int((time.monotonic() - t0) * 1000)
    total_latency = sum(
        v for v in (state.get("latency_ms") or {}).values()
    ) + latency_ms

    await audit.log(
        "turn.complete",
        session_id=session_id,
        turn_id=turn_id,
        latency_ms=total_latency,
        payload={
            "final_message_len": len(final_message),
            "visual_type": visual_payload.get("type") if visual_payload else None,
            "pending_count": len(all_pending),
            "provider_used": llm_response.provider_used,
        },
    )

    return {
        "final_message": final_message,
        "visual_payload": visual_payload,
        "pending_confirmations": all_pending,
        "latency_ms": {**state.get("latency_ms", {}), "synthesizer": latency_ms},
        "provider_used": llm_response.provider_used,
    }
