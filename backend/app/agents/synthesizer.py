"""Synthesizer node — composes one coherent reply from sub-agent outputs."""

from __future__ import annotations

import json
import time
from pathlib import Path

from sqlalchemy import select

from app.audit import logger as audit
from app.graphs.state import ConciergeState, SynthesizerOutput, VisualPayload
from app.outcomes.recorder import record_outcome


async def _load_model_from_db(model_id: str) -> dict | None:
    """Look up a model in the catalog. Returns canonical dict the UI can render.

    Falls back to the seed JSON if the DB is unreachable so the smoke
    tests / keyless dev path still work.
    """
    if not model_id:
        return None
    try:
        from app.db.models import ModelCatalog
        from app.db.session import AsyncSessionLocal

        async with AsyncSessionLocal() as session:
            row: ModelCatalog | None = await session.scalar(
                select(ModelCatalog).where(ModelCatalog.id == model_id)
            )
            if row is None:
                return None
            return {
                "id": row.id,
                "display_name": row.display_name,
                "tagline": row.tagline,
                "tagline_long": row.tagline_long,
                "body_style": row.body_style,
                "segment": row.segment,
                "powertrain": row.powertrain,
                "starting_price_inr": row.starting_price_inr,
                "hero_image_key": row.hero_image_key,
                "nav_image_key": row.nav_image_key,
                "details_url": row.details_url,
                "book_url": row.book_url,
                "battery_kwh_options": row.battery_kwh_options,
                "claimed_range_km": row.claimed_range_km,
                "variants": row.variants,
                "colors": row.colors,
                "key_features": row.key_features,
                "specs": row.specs,
                "gallery_image_urls": row.gallery_image_urls,
                "raw": row.raw,
            }
    except Exception:
        # Fall through to JSON seed
        pass

    try:
        seed_path = Path(__file__).resolve().parents[3] / "data" / "catalog_seed.json"
        if seed_path.exists():
            seed = json.loads(seed_path.read_text(encoding="utf-8"))
            for m in seed.get("models", []):
                if m.get("id") == model_id:
                    return m
    except Exception:
        pass
    return None


_DEFAULT_COLOR_SWATCHES: list[dict] = [
    {"name": "Pristine White", "swatch_hex": "#F4F4F4"},
    {"name": "Cosmic Black", "swatch_hex": "#101820"},
    {"name": "Empowered Oxide", "swatch_hex": "#3A4A55"},
    {"name": "Flame Red", "swatch_hex": "#A00020"},
]


def _build_model_card_data(model: dict, llm_overlay: dict | None = None) -> dict:
    """Build the canonical ModelCard payload from a catalog model row.

    LLM-returned fields (selected variant, on-road price, fit_reason) overlay
    the catalog data so the UI always has the full picture even when the
    model returned sparse structured output.
    """
    overlay = llm_overlay or {}

    variants_raw = model.get("variants") or []
    variants = [
        v if isinstance(v, dict) else {"name": str(v)}
        for v in variants_raw
    ]
    if not variants:
        variants = [{"name": "Standard"}]

    data: dict = {
        "model_id": model.get("id") or model.get("model_id"),
        "display_name": model.get("display_name"),
        "tagline": model.get("tagline"),
        "tagline_long": model.get("tagline_long"),
        "segment": model.get("segment"),
        "powertrain": model.get("powertrain"),
        "body_style": model.get("body_style"),
        "starting_price_inr": model.get("starting_price_inr"),
        "hero_image_key": model.get("hero_image_key"),
        "nav_image_key": model.get("nav_image_key"),
        "details_url": model.get("details_url"),
        "book_url": model.get("book_url"),
        "battery_kwh_options": model.get("battery_kwh_options"),
        "claimed_range_km": model.get("claimed_range_km"),
        "variants": variants,
        "colors": model.get("colors") or _DEFAULT_COLOR_SWATCHES,
        "key_features": model.get("key_features") or [],
        "specs": model.get("specs") or {},
        "gallery_image_urls": model.get("gallery_image_urls") or [],
    }

    # Overlay LLM-returned fields when present (they win for ephemeral context)
    if overlay.get("selected_variant"):
        sv = overlay["selected_variant"]
        data["selected_variant"] = {
            "name": sv.get("variant") or sv.get("name"),
            "features": sv.get("features", []),
        }
    if overlay.get("on_road_price"):
        price = overlay["on_road_price"]
        data["on_road_price"] = {
            "city": price.get("city"),
            "ex_showroom_inr": price.get("ex_showroom_inr"),
            "rto_inr": price.get("rto_inr"),
            "insurance_handling_inr": price.get("insurance_handling_inr"),
            "on_road_inr": price.get("on_road_inr"),
        }
    if overlay.get("recommended_models"):
        first = overlay["recommended_models"][0] if overlay["recommended_models"] else {}
        if first.get("fit_reason"):
            data["fit_reason"] = first["fit_reason"]

    return data


_PROMPT_PATH = Path(__file__).parent / "prompts" / "synthesizer.md"


# BCP-47 → human-readable language name, used to instruct the LLM what
# script to reply in. Covers the languages Sarvam's bulbul:v2 supports;
# adding a new entry here is sufficient to enable a new UI language.
_LANGUAGE_NAME: dict[str, str] = {
    "en-IN": "English (India)",
    "hi-IN": "Hindi",
    "ta-IN": "Tamil",
    "te-IN": "Telugu",
    "mr-IN": "Marathi",
    "bn-IN": "Bengali",
    "kn-IN": "Kannada",
    "ml-IN": "Malayalam",
    "gu-IN": "Gujarati",
    "pa-IN": "Punjabi",
}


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


async def _pick_visual_payload(
    state: ConciergeState,
    synthesizer_result: dict,
) -> dict | None:
    """Pick + enrich the visual payload.

    Always merges canonical model data from the DB catalog so the UI never
    receives sparse data when the LLM returns null fields.
    """
    sub_outputs: dict[str, dict] = state.get("sub_agent_outputs", {})
    extracted_intents: list[dict] = state.get("extracted_intents", [])
    extracted_entities: dict = state.get("extracted_entities", {})

    # Find primary intent's agent
    primary_agent: str | None = None
    from app.graphs.state import INTENT_TO_AGENTS
    for intent in extracted_intents:
        if intent.get("primary"):
            agents = INTENT_TO_AGENTS.get(intent.get("name", ""), [])
            if agents:
                primary_agent = agents[0]
                break

    candidates: list[tuple[str, dict]] = []
    if primary_agent and primary_agent in sub_outputs:
        candidates.append((primary_agent, sub_outputs[primary_agent]))
    for name, output in sub_outputs.items():
        if name != primary_agent:
            candidates.append((name, output))

    for _name, output in candidates:
        hint = output.get("visual_hint")
        if not hint:
            continue
        structured = output.get("structured", {}) or {}

        if hint == "model_card":
            # Resolve model_id from LLM output OR extracted entities
            recs = structured.get("recommended_models", []) or []
            model_id = (
                (recs[0].get("model_id") if recs else None)
                or extracted_entities.get("model_id")
            )
            model = await _load_model_from_db(model_id) if model_id else None
            if model:
                data = _build_model_card_data(model, llm_overlay=structured)
            else:
                data = structured
            return {"type": hint, "data": data, "layout_hint": "right_panel"}

        if hint == "dealer_handoff":
            # Sales agent puts the handoff_to_dealer tool result on the
            # `dealer_handoff` field of its structured output. Strip the rest
            # so the visual payload renders the handoff bundle exclusively.
            bundle = structured.get("dealer_handoff") or structured
            return {"type": hint, "data": bundle, "layout_hint": "right_panel"}

        return {"type": hint, "data": structured, "layout_hint": "right_panel"}

    return None


async def run_synthesizer(state: ConciergeState) -> dict:
    """Synthesizer node — composes one coherent reply."""
    from app.providers import call_llm

    t0 = time.monotonic()
    session_id = state.get("session_id")
    turn_id = state.get("turn_id")

    system_prompt = _load_prompt()
    # Locale steering — append a small instruction so the LLM replies in
    # the customer's chosen language. Tool / agent OUTPUTS stay in English
    # internally (so structured JSON, model_ids, amounts stay parsable),
    # but the final_message string is rendered in `locale`.
    locale = (state.get("locale") or "en-IN").strip()
    language_name = _LANGUAGE_NAME.get(locale, "English (India)")
    if locale != "en-IN":
        system_prompt += (
            f"\n\n## Language\n\n"
            f"Reply to the customer in **{language_name}** (BCP-47 `{locale}`). "
            f"Use the {language_name} script natively. Keep model names, variant "
            f"names, prices in INR, and tool/agent identifiers exactly as they "
            f"appear in the sub-agent outputs — translate the surrounding prose, "
            f"not the proper nouns or numbers."
        )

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

    # Pick + enrich visual payload (async — pulls canonical model data from DB)
    visual_payload = await _pick_visual_payload(state, structured)

    # Pull cross-sell chip suggestions. LLM-supplied values win; if the LLM
    # didn't fill them in (sparse Gemini output), aggregate per-sub-agent
    # suggestions, then fall back to the mock provider's heuristic table.
    suggested_next_actions: list[dict] = []
    llm_actions = structured.get("suggested_next_actions") or []
    if isinstance(llm_actions, list):
        for action in llm_actions:
            if isinstance(action, dict) and action.get("label"):
                suggested_next_actions.append(action)
    if not suggested_next_actions:
        from app.providers.mock import _pick_next_actions  # safe — pure helper
        suggested_next_actions = _pick_next_actions(state.get("sub_agent_outputs", {}))
    # Cap at 3 chips
    suggested_next_actions = suggested_next_actions[:3]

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

    # C.1 — Capture conversion outcomes from successful gated tool calls.
    # We inspect tool_calls_made across all sub-agent outputs for confirmed gated calls
    # to conversion-relevant tools.
    _CONVERSION_TOOLS = frozenset({
        "book_test_drive", "reserve_vehicle", "book_service_slot",
        "draft_subscription_contract", "dispatch_rsa",
    })
    try:
        customer_id = state.get("customer_id")
        extracted_intents: list[dict] = state.get("extracted_intents", [])
        intent_name = "unknown"
        for _intent in extracted_intents:
            if _intent.get("primary"):
                intent_name = _intent.get("name", "unknown")
                break

        for agent_name, output_dict in state.get("sub_agent_outputs", {}).items():
            for tc in output_dict.get("tool_calls_made", []):
                tool_name = tc.get("name", "")
                if tool_name in _CONVERSION_TOOLS and tc.get("result") and not tc.get("error"):
                    # Successful conversion-type tool call — record conversion outcome
                    await record_outcome(
                        customer_id=customer_id,
                        session_id=session_id,
                        turn_id=turn_id,
                        agent=agent_name,
                        intent=intent_name,
                        action=tool_name,
                        outcome_type="conversion",
                        outcome_value=1.0,
                        meta={"tool": tool_name, "result_keys": list((tc.get("result") or {}).keys())},
                    )
    except Exception:
        # Never crash the synthesis — outcome capture is best-effort
        pass

    return {
        "final_message": final_message,
        "visual_payload": visual_payload,
        "pending_confirmations": all_pending,
        "suggested_next_actions": suggested_next_actions,
        "latency_ms": {**state.get("latency_ms", {}), "synthesizer": latency_ms},
        "provider_used": llm_response.provider_used,
    }
