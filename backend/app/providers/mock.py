"""Deterministic mock LLM provider.

Used when settings.provider_use_mocks=True (default in dev/CI).
No API keys required. All responses are rule-based / keyword-driven.
"""

from __future__ import annotations

import re
import time
from typing import TYPE_CHECKING, Type

from pydantic import BaseModel

if TYPE_CHECKING:
    from app.providers.llm import LLMResponse

# ---------------------------------------------------------------------------
# Known catalog model IDs — used for entity extraction
# ---------------------------------------------------------------------------

_KNOWN_MODEL_IDS: list[str] = [
    "sierra", "harrier_ice", "harrier_ev", "safari",
    "nexon_ice", "nexon_ev", "curvv_ice", "curvv_ev",
    "punch_ice", "punch_ev", "altroz_ice", "altroz_ev",
    "tiago_ice", "tiago_ev", "tigor_ice", "tigor_ev",
]

# Keyword → model_id mapping (partial name → catalog id)
_MODEL_KEYWORDS: dict[str, str] = {
    "nexon ev": "nexon_ev",
    "nexon.ev": "nexon_ev",
    "nexon electric": "nexon_ev",
    "nexon": "nexon_ev",  # default to EV on ambiguity for prompt context
    "curvv ev": "curvv_ev",
    "curvv.ev": "curvv_ev",
    "curvv electric": "curvv_ev",
    "curvv": "curvv_ev",
    "harrier ev": "harrier_ev",
    "harrier.ev": "harrier_ev",
    "harrier electric": "harrier_ev",
    "harrier": "harrier_ice",
    "safari": "safari",
    "sierra": "sierra",
    "punch ev": "punch_ev",
    "punch.ev": "punch_ev",
    "punch electric": "punch_ev",
    "punch": "punch_ice",
    "altroz ev": "altroz_ev",
    "altroz": "altroz_ice",
    "tiago ev": "tiago_ev",
    "tiago": "tiago_ice",
    "tigor ev": "tigor_ev",
    "tigor": "tigor_ice",
}

_CITIES: list[str] = [
    "bengaluru", "bangalore", "hyderabad", "mumbai", "delhi",
    "pune", "chennai", "kolkata", "ahmedabad", "jaipur",
    "mysore", "kochi", "nagpur", "surat", "gurgaon",
]

_COLOR_KEYWORDS: list[str] = [
    "white", "black", "red", "blue", "grey", "gray",
    "oxide", "empowered oxide", "daytona", "coral", "pure",
]


# ---------------------------------------------------------------------------
# Entity extraction helpers
# ---------------------------------------------------------------------------

def _extract_model_id(text: str) -> str | None:
    lower = text.lower()
    # Try longest match first
    for phrase, model_id in sorted(_MODEL_KEYWORDS.items(), key=lambda x: -len(x[0])):
        if phrase in lower:
            return model_id
    return None


def _extract_city(text: str) -> str | None:
    lower = text.lower()
    for city in _CITIES:
        if city in lower:
            return city.capitalize()
    return None


def _extract_budget_inr(text: str) -> int | None:
    # Match patterns like "18 lakh", "₹22.4 lakh", "22,40,000"
    patterns = [
        r"[₹rs\.]*\s*(\d+(?:\.\d+)?)\s*lakh",
        r"[₹rs\.]*\s*(\d{1,3}(?:,\d{2,3})+)",
    ]
    for pattern in patterns:
        m = re.search(pattern, text, re.IGNORECASE)
        if m:
            raw = m.group(1).replace(",", "")
            val = float(raw)
            # Heuristic: if value < 1000, it's in lakhs
            if val < 1000:
                return int(val * 100_000)
            return int(val)
    return None


def _extract_daily_km(text: str) -> int | None:
    m = re.search(r"(\d+)\s*km\s*(?:a\s*day|daily|per\s*day)", text, re.IGNORECASE)
    return int(m.group(1)) if m else None


def _extract_destination(text: str) -> str | None:
    m = re.search(r"(?:to|trip\s+to|drive\s+to)\s+([A-Z][a-z]+)", text)
    return m.group(1) if m else None


def _extract_entities(text: str) -> dict:
    entities: dict = {}
    model_id = _extract_model_id(text)
    if model_id:
        entities["model_id"] = model_id
    city = _extract_city(text)
    if city:
        entities["city"] = city
    budget = _extract_budget_inr(text)
    if budget:
        entities["budget_inr"] = budget
    daily_km = _extract_daily_km(text)
    if daily_km:
        entities["daily_km"] = daily_km
    dest = _extract_destination(text)
    if dest:
        entities["destination"] = dest
    return entities


# ---------------------------------------------------------------------------
# Intent detection
# ---------------------------------------------------------------------------

def _detect_intents(text: str) -> list[dict]:
    lower = text.lower()
    intents: list[dict] = []

    # Greeting
    if re.search(r"\b(hello|hi|hey|good morning|good afternoon|namaste)\b", lower):
        intents.append({"name": "smalltalk", "confidence": 0.95, "primary": not intents})

    # Model browsing
    if re.search(
        r"\b(show|see|browse|look at|what are|list|options|available|tell me about)\b",
        lower,
    ) or _extract_model_id(text):
        if not any(i["name"] in ("compare_models", "configure_variant") for i in intents):
            intents.append({"name": "browse_models", "confidence": 0.90, "primary": not intents})

    # Compare
    if re.search(r"\b(compare|versus|vs\.?|difference between)\b", lower):
        intents = [i for i in intents if i["name"] != "browse_models"]
        intents.append({"name": "compare_models", "confidence": 0.92, "primary": not intents})

    # Configure / variant
    if re.search(
        r"\b(configure|variant|color|colour|spec|feature|version|trim)\b", lower
    ) or any(c in lower for c in _COLOR_KEYWORDS):
        intents.append({"name": "configure_variant", "confidence": 0.85, "primary": not intents})

    # Price
    if re.search(r"\b(price|on.road|ex.showroom|cost|how much)\b", lower):
        intents.append({"name": "get_price", "confidence": 0.93, "primary": not intents})

    # EMI / loan / finance
    if re.search(r"\b(emi|loan|down payment|monthly|finance|instalment|installment)\b", lower):
        intents.append({"name": "get_emi", "confidence": 0.88, "primary": not intents})

    # Insurance
    if re.search(r"\b(insurance|insure|premium|coverage)\b", lower):
        intents.append({"name": "get_insurance", "confidence": 0.87, "primary": not intents})

    # Test drive
    if re.search(r"\b(test drive|test.drive|book.*drive|schedule.*drive)\b", lower):
        intents.append({"name": "book_test_drive", "confidence": 0.91, "primary": not intents})

    # Reserve
    if re.search(r"\b(reserve|book now|book the|put.*deposit)\b", lower):
        intents.append({"name": "reserve_vehicle", "confidence": 0.90, "primary": not intents})

    # EV range / trip
    if re.search(r"\b(range|charging|charger|charge|ev trip|battery)\b", lower):
        intents.append({"name": "ev_range_check", "confidence": 0.82, "primary": not intents})

    if re.search(r"\b(trip|drive to|travel to|commute|journey)\b", lower):
        intents.append({"name": "ev_trip_plan", "confidence": 0.80, "primary": not intents})

    if re.search(r"\b(charging station|find.*charge|charger near|where.*charge)\b", lower):
        intents.append({"name": "find_charger", "confidence": 0.83, "primary": not intents})

    # Service
    if re.search(r"\b(service|my car status|maintenance|repair|workshop)\b", lower):
        intents.append({"name": "service_status", "confidence": 0.85, "primary": not intents})

    # Roadside emergency
    if re.search(r"\b(tire burst|tyre burst|broken down|breakdown|accident|emergency|flat tire|flat tyre)\b", lower):
        intents.append({"name": "roadside_emergency", "confidence": 0.97, "primary": not intents})

    # Documents
    if re.search(r"\b(rc|registration|insurance certificate|document|policy|warranty)\b", lower):
        intents.append({"name": "fetch_document", "confidence": 0.86, "primary": not intents})

    # Subscription
    if re.search(r"\b(subscription|subscribe|monthly plan)\b", lower):
        intents.append({"name": "subscription_quote", "confidence": 0.84, "primary": not intents})

    # If nothing matched → out_of_scope
    if not intents:
        intents.append({"name": "out_of_scope", "confidence": 0.70, "primary": True})

    # Ensure exactly one primary=True
    has_primary = any(i["primary"] for i in intents)
    if not has_primary and intents:
        intents[0]["primary"] = True

    return intents


# ---------------------------------------------------------------------------
# Mock IntentExtraction response
# ---------------------------------------------------------------------------

def _mock_intent_extraction(user_message: str) -> dict:
    from app.graphs.state import IntentExtraction, Intent

    intents_raw = _detect_intents(user_message)
    entities = _extract_entities(user_message)
    requires_auth = any(
        i["name"] in ("fetch_document", "download_document", "service_status",
                       "book_service", "roadside_emergency", "rsa_dispatch")
        for i in intents_raw
    )
    return {
        "intents": intents_raw,
        "entities": entities,
        "requires_authentication": requires_auth,
    }


# ---------------------------------------------------------------------------
# Mock SalesStructured response
# ---------------------------------------------------------------------------

async def _mock_sales_structured(state: dict, entities: dict) -> dict:
    """Simulate Sales sub-agent by calling real tools and assembling structured output."""
    from app.tools.registry import execute_tool, ToolContext, GatedPending

    ctx = ToolContext(
        session_id=state.get("session_id"),
        turn_id=state.get("turn_id"),
    )

    model_id = entities.get("model_id", "nexon_ev")
    city = entities.get("city", "Bengaluru")

    recommended_models = []
    selected_variant = None
    on_road_price = None
    next_action = "browse"
    visual_hint = "model_card"

    # Check intents
    intents = state.get("extracted_intents", [])
    intent_names = [i.get("name") for i in intents]

    # Always fetch model info
    try:
        variant_info = await execute_tool("get_variant", {"model_id": model_id, "variant": None}, ctx)
        if "error" not in variant_info:
            variants = variant_info.get("variants", ["Standard"])
            recommended_models.append({
                "model_id": model_id,
                "display_name": variant_info.get("display_name", model_id),
                "segment": variant_info.get("specs", {}).get("segment", ""),
                "starting_price_inr": variant_info.get("starting_price_inr", 0),
                "powertrain": variant_info.get("specs", {}).get("powertrain", ""),
                "fit_reason": f"Matches your inquiry for {model_id.replace('_', ' ').title()}",
            })
            if variants:
                selected_variant = {
                    "model_id": model_id,
                    "variant": variants[0],
                    "features": [],
                }
    except Exception:
        pass

    # Get price if price intent
    if "get_price" in intent_names or not recommended_models:
        try:
            price_result = await execute_tool(
                "get_on_road_price",
                {"model_id": model_id, "variant": None, "city": city},
                ctx,
            )
            if "error" not in price_result:
                on_road_price = {
                    "model_id": model_id,
                    "variant": price_result.get("variant", "Base"),
                    "city": city,
                    "ex_showroom_inr": price_result.get("ex_showroom_inr", 0),
                    "rto_inr": price_result.get("rto_inr", 0),
                    "insurance_handling_inr": price_result.get("insurance_handling_inr", 0),
                    "on_road_inr": price_result.get("on_road_inr", 0),
                }
                next_action = "configure"
        except Exception:
            pass

    # Compare if compare intent
    if "compare_models" in intent_names:
        visual_hint = "model_comparison"
        next_action = "compare"

    # Test drive intent
    if "book_test_drive" in intent_names:
        next_action = "test_drive"

    # Reserve intent (will surface as gated)
    pending_confirmations = []
    if "reserve_vehicle" in intent_names:
        next_action = "reserve"
        try:
            result = await execute_tool(
                "reserve_vehicle",
                {
                    "model_id": model_id,
                    "variant": None,
                    "color": None,
                    "city": city,
                    "customer_phone": "+91 99000 00001",
                    "deposit_inr": 25000,
                },
                ctx,
            )
            if isinstance(result, GatedPending):
                pending_confirmations.append({
                    "token": result.token,
                    "tool": result.tool,
                    "summary": result.summary,
                    "expires_in_seconds": result.expires_in_seconds,
                })
        except (KeyError, AttributeError, TypeError) as exc:
            # Only swallow programming errors in entity extraction — let DB / network
            # errors propagate so they are visible in logs rather than silently dropping
            # the pending_confirmations list.
            import logging
            logging.getLogger(__name__).warning("reserve_vehicle mock error: %s", exc)

    # Phase H — build thinking trace bullets
    display_name = recommended_models[0].get("display_name", model_id) if recommended_models else model_id
    thinking = [
        f"User wants {display_name.replace('_', ' ')}",
        f"Catalog hit: {display_name}",
    ]
    if "get_price" in intent_names and city:
        thinking.append(f"Fetching on-road price for {city}")
    elif on_road_price:
        thinking.append(f"Price data retrieved for {city}")
    else:
        thinking.append("Showing model overview")
    if "book_test_drive" in intent_names:
        thinking.append("Routing to test drive booking flow")
    elif "reserve_vehicle" in intent_names:
        thinking.append("Reservation requires gated confirmation")

    return {
        "recommended_models": recommended_models,
        "selected_variant": selected_variant,
        "on_road_price": on_road_price,
        "next_action": next_action,
        "visual_hint": visual_hint,
        "_pending_confirmations": pending_confirmations,
        "_thinking": thinking,
    }


# ---------------------------------------------------------------------------
# Mock SynthesizerOutput
# ---------------------------------------------------------------------------

# Default next-action chips per visual_hint — used by the mock synthesizer
# so keyless dev mirrors the production cross-sell behaviour.
_DEFAULT_NEXT_ACTIONS: dict[str, list[dict]] = {
    "model_card": [
        {"label": "Calculate my EMI", "hint_text": "What's my EMI on this model?", "target_intent": "get_emi"},
        {"label": "Insurance options", "hint_text": "Show me insurance options", "target_intent": "get_insurance"},
        {"label": "Book a test drive", "hint_text": "I'd like to book a test drive", "target_intent": "book_test_drive"},
    ],
    "emi_panel": [
        {"label": "Add insurance quote", "hint_text": "Get me a Tata AIG insurance quote", "target_intent": "get_insurance"},
        {"label": "Exchange my car", "hint_text": "What's my current car worth?", "target_intent": "exchange_car"},
        {"label": "Reserve this vehicle", "hint_text": "I want to reserve this vehicle", "target_intent": "reserve_vehicle"},
    ],
    "insurance_panel": [
        {"label": "Compare add-ons", "hint_text": "Tell me about the add-ons", "target_intent": "get_insurance"},
        {"label": "Calculate my EMI", "hint_text": "What's my EMI?", "target_intent": "get_emi"},
        {"label": "Book a test drive", "hint_text": "Book me a test drive", "target_intent": "book_test_drive"},
    ],
    "exchange_panel": [
        {"label": "EMI on new vehicle", "hint_text": "What's my EMI on the new vehicle?", "target_intent": "get_emi"},
        {"label": "Insurance options", "hint_text": "Show me insurance options", "target_intent": "get_insurance"},
        {"label": "Reserve this vehicle", "hint_text": "I want to reserve this vehicle", "target_intent": "reserve_vehicle"},
    ],
    "trip_map": [
        {"label": "Reserve charger", "hint_text": "Reserve a fast charger at my stop", "target_intent": "find_charger"},
        {"label": "Compare with petrol", "hint_text": "How does this compare to petrol?", "target_intent": "ev_range_check"},
        {"label": "Book a test drive", "hint_text": "Book me a test drive", "target_intent": "book_test_drive"},
    ],
    "trip_plan": [
        {"label": "Find chargers nearby", "hint_text": "Where are the chargers near me?", "target_intent": "find_charger"},
        {"label": "Compare with petrol", "hint_text": "How does this compare to petrol?", "target_intent": "ev_range_check"},
        {"label": "Plan another trip", "hint_text": "Plan another trip", "target_intent": "ev_trip_plan"},
    ],
    "service_status": [
        {"label": "Approve the bill", "hint_text": "I want to approve the bill", "target_intent": "book_service"},
        {"label": "Request a loaner", "hint_text": "Can I get a loaner vehicle?", "target_intent": "request_loaner"},
        {"label": "Schedule next service", "hint_text": "Schedule my next service", "target_intent": "book_service"},
    ],
    "subscription_quote": [
        {"label": "Compare tenures", "hint_text": "Compare 18 / 24 / 36 month tenures", "target_intent": "subscription_quote"},
        {"label": "Book now", "hint_text": "I want to book this subscription", "target_intent": "draft_subscription"},
        {"label": "See ownership instead", "hint_text": "What about ownership instead of subscription?", "target_intent": "get_emi"},
    ],
    "rsa_dispatch": [
        {"label": "Track technician", "hint_text": "Where is my technician right now?", "target_intent": "rsa_dispatch"},
        {"label": "Call helpline", "hint_text": "Connect me to the Tata helpline", "target_intent": "roadside_emergency"},
        {"label": "Report another issue", "hint_text": "I have another issue to report", "target_intent": "roadside_emergency"},
    ],
    "document_gallery": [
        {"label": "Renew insurance", "hint_text": "Help me renew my insurance", "target_intent": "get_insurance"},
        {"label": "Check warranty", "hint_text": "What's my warranty status?", "target_intent": "check_warranty"},
        {"label": "Download manual", "hint_text": "Download my owner's manual", "target_intent": "download_document"},
    ],
    "lifestyle_quiz": [
        {"label": "Skip — show top picks", "hint_text": "Just show me your top picks", "target_intent": "browse_models"},
    ],
    "model_recommendations": [
        {"label": "Compare top two", "hint_text": "Compare the top two for me", "target_intent": "compare_models"},
        {"label": "Calculate EMI", "hint_text": "What's the EMI on the top pick?", "target_intent": "get_emi"},
        {"label": "Book test drive", "hint_text": "Book me a test drive on the top pick", "target_intent": "book_test_drive"},
    ],
    "model_comparison": [
        {"label": "Calculate EMI", "hint_text": "What's my EMI on these?", "target_intent": "get_emi"},
        {"label": "Book test drive", "hint_text": "Book a test drive", "target_intent": "book_test_drive"},
        {"label": "See subscription", "hint_text": "Show me the subscription option", "target_intent": "subscription_quote"},
    ],
    "generated_image": [
        {"label": "Regenerate", "hint_text": "Regenerate the image", "target_intent": "generate_family_visual"},
        {"label": "Different scene", "hint_text": "Try a different scene", "target_intent": "generate_family_visual"},
        {"label": "Book test drive", "hint_text": "Book me a test drive in this model", "target_intent": "book_test_drive"},
    ],
}

_FALLBACK_NEXT_ACTIONS: list[dict] = [
    {"label": "Browse models", "hint_text": "Show me Tata Motors models", "target_intent": "browse_models"},
    {"label": "EMI calculator", "hint_text": "Calculate EMI for a Nexon EV", "target_intent": "get_emi"},
    {"label": "Subscription plans", "hint_text": "Show me subscription plans", "target_intent": "subscription_quote"},
]


def _pick_next_actions(sub_agent_outputs: dict) -> list[dict]:
    """Pick 2-3 chip suggestions based on the primary sub-agent's visual_hint.

    Mirrors what the real synthesizer would produce when the LLM follows
    the prompt — so the keyless dev / test path has the same UX.
    """
    for output in sub_agent_outputs.values():
        if not output:
            continue
        hint = output.get("visual_hint")
        if hint and hint in _DEFAULT_NEXT_ACTIONS:
            return _DEFAULT_NEXT_ACTIONS[hint]
    return _FALLBACK_NEXT_ACTIONS


def _mock_synthesizer_output(user_message: str, sub_agent_outputs: dict) -> dict:
    """Compose a reply from sub-agent outputs.

    Returns visual_payload=None — the Synthesizer node's _pick_visual_payload()
    is responsible for shaping the payload data correctly (extracting model_id
    from recommended_models, etc.). Returning a payload here would short-circuit
    that logic with a raw structured dump.
    """
    parts = []

    for agent_name, output in sub_agent_outputs.items():
        if not output:
            continue
        summary = output.get("summary", "")
        if summary and not output.get("partial", False):
            parts.append(summary)
        elif output.get("partial"):
            parts.append(f"(The {agent_name} specialist is still gathering information.)")

    if not parts:
        # Smalltalk / fallback
        parts = [
            f"Hello! I'm your Tata Motors concierge. "
            f"I can help you explore our lineup, get prices, book test drives, and more. "
            f"What would you like to know?"
        ]

    final_message = " ".join(parts)

    return {
        "final_message": final_message,
        "visual_payload": None,
        "suggested_next_actions": _pick_next_actions(sub_agent_outputs),
    }


# ---------------------------------------------------------------------------
# Main entry point
# ---------------------------------------------------------------------------

async def call_mock(
    messages: list[dict],
    tools: list | None,
    response_schema: type[BaseModel] | None,
    state: dict | None = None,
) -> dict:
    """Deterministic mock LLM call. Returns a dict compatible with LLMResponse."""
    t0 = time.monotonic()

    # Extract the user message from messages
    user_message = ""
    for msg in reversed(messages):
        if msg.get("role") == "user":
            user_message = msg.get("content", "")
            break
    if not user_message:
        user_message = messages[-1].get("content", "") if messages else ""

    # Route by response_schema type
    schema_name = response_schema.__name__ if response_schema else ""

    if schema_name == "IntentExtraction":
        structured = _mock_intent_extraction(user_message)
        text = ""
    elif schema_name == "SalesStructured":
        entities = {}
        if state:
            entities = state.get("extracted_entities", {})
            # Also try extracting from user message
            if not entities:
                entities = _extract_entities(user_message)
        structured_raw = await _mock_sales_structured(state or {}, entities)
        pending = structured_raw.pop("_pending_confirmations", [])
        thinking = structured_raw.pop("_thinking", [])
        structured = structured_raw
        structured["_pending_confirmations"] = pending
        structured["_thinking"] = thinking
        text = ""
    elif schema_name == "SynthesizerOutput":
        # Extract sub-agent outputs from system message or user message
        sub_outputs: dict = {}
        if state:
            sub_outputs = state.get("sub_agent_outputs", {})
        result = _mock_synthesizer_output(user_message, sub_outputs)
        structured = result
        text = ""
    else:
        # Free text response
        text = (
            f"I'm the Tata Motors concierge. Based on your message, "
            f"I can help you find the right Tata vehicle. "
            f"Please tell me more about what you're looking for."
        )
        structured = None

    latency_ms = int((time.monotonic() - t0) * 1000)

    return {
        "text": text,
        "structured": structured,
        "tool_calls": [],
        "provider_used": "mock",
        "latency_ms": latency_ms,
    }
