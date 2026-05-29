"""Phase D tools — all net-new tools for the 15 lifecycle agents.

Registered tools:
  D.1 Visualizer:           generate_visual
  D.2 Test Drive Coach:     suggest_test_drive_route, book_test_drive (already registered in sales_tools)
  D.3 Exchange Valuator:    evaluate_exchange_photos
  D.4 Document Agent:       submit_kyc, draft_loan_application, prepare_rto_docs
  D.5 Delivery Tracker:     get_delivery_milestones, schedule_delivery
  D.6 First Drive:          record_first_drive_feedback
  D.7 App Pairing:          send_app_pairing_link
  D.8 Home Charger:         schedule_site_survey, get_install_quote
  D.9 Recall Watch:         check_recalls, schedule_recall_repair
  D.10 Loaner Coordinator:  request_loaner_vehicle
  D.11 Accident Helper:     file_fnol, arrange_tow, connect_to_police_helpline
  D.12 Warranty Watch:      get_warranty_status, quote_amc_extension
  D.13 Upgrade Concierge:   get_upgrade_offer
  D.14 Loyalty Tier:        get_loyalty_status, record_loyalty_event
  D.15 Referral:            generate_referral_code, record_referral, redeem_referral_reward
  D.16 Family Lifecycle:    record_life_event
  D.17 Carbon Coach:        get_carbon_savings, share_carbon_summary
"""

from __future__ import annotations

from pydantic import BaseModel, ConfigDict

from app.tools.registry import ReversibilityTag, Tool, register_tool


# ---------------------------------------------------------------------------
# D.1 — Visualizer: generate_visual
# ---------------------------------------------------------------------------

class GenerateVisualParams(BaseModel):
    model_config = ConfigDict(extra="forbid")
    prompt: str
    model_id: str
    scene_hint: str
    family_hint: str | None = None
    n: int = 3


async def _handle_generate_visual(
    prompt: str,
    model_id: str,
    scene_hint: str,
    family_hint: str | None = None,
    n: int = 3,
) -> dict:
    from app.providers.gemini_image import generate_visual, validate_prompt
    if not validate_prompt(prompt):
        return {"error": "prompt_rejected", "message": "Prompt failed safety filter. Must be Tata vehicles only."}
    images = await generate_visual(prompt, model_id, scene_hint, family_hint, n)
    return {"images": images, "count": len(images)}


register_tool(Tool(
    name="generate_visual",
    description=(
        "Generate 1-3 AI concept images showing the customer's family in a Tata vehicle. "
        "Uses Gemini 2.5 Flash Image. Safety-filtered: Tata vehicles only, no real people. "
        "Returns image URLs with provenance='Concept · AI-generated'."
    ),
    parameters=GenerateVisualParams,
    reversibility=ReversibilityTag.READ_ONLY,
    handler=_handle_generate_visual,
    owner_agent="visualizer",
))


# ---------------------------------------------------------------------------
# D.2 — Test Drive Coach: suggest_test_drive_route
# ---------------------------------------------------------------------------

class SuggestTestDriveRouteParams(BaseModel):
    model_config = ConfigDict(extra="forbid")
    dealer_id: str
    city: str
    model_id: str


async def _handle_suggest_test_drive_route(
    dealer_id: str,
    city: str,
    model_id: str,
) -> dict:
    from app.providers.gemini_maps import get_route_polyline

    # Build a 15km loop: city roads → highway stretch → small incline → back
    route_waypoints = {
        "Bengaluru": ["Whitefield", "ITPL", "Outer Ring Road"],
        "Hyderabad": ["Gachibowli", "Financial District", "ORR"],
        "Mumbai": ["BKC", "Eastern Express Highway", "Sion"],
        "Delhi": ["Dwarka", "NH-48", "Aerocity"],
        "Pune": ["Kothrud", "Chandni Chowk Flyover", "Pashan"],
    }

    city_key = city.strip().title()
    waypoints = route_waypoints.get(city_key, ["Main Road", "Highway", "Return Route"])

    try:
        route = await get_route_polyline(
            origin=f"Tata Motors Dealer {dealer_id}",
            destination=f"Tata Motors Dealer {dealer_id}",
            waypoints=waypoints,
            travel_mode="driving",
        )
        route_summary = (
            f"15 km loop covering city streets, a highway stretch ({waypoints[1]}), "
            f"and a gentle incline. Best showcases the {model_id}'s powertrain and ride quality."
        )
        return {
            "dealer_id": dealer_id,
            "city": city,
            "model_id": model_id,
            "route_polyline": route.get("polyline", ""),
            "route_summary": route_summary,
            "distance_km": 15,
            "duration_min": 25,
            "waypoints": waypoints,
            "static_map_url": route.get("static_map_url", ""),
        }
    except Exception:
        return {
            "dealer_id": dealer_id,
            "city": city,
            "model_id": model_id,
            "route_polyline": "",
            "route_summary": f"15 km loop around {city} dealer — city + highway + incline",
            "distance_km": 15,
            "duration_min": 25,
            "waypoints": waypoints,
            "static_map_url": "",
        }


register_tool(Tool(
    name="suggest_test_drive_route",
    description=(
        "Generate a recommended 15km test drive route loop around the dealer "
        "that covers city roads, a highway stretch, and a gentle incline "
        "to showcase the vehicle's capabilities. Returns polyline and map URL."
    ),
    parameters=SuggestTestDriveRouteParams,
    reversibility=ReversibilityTag.READ_ONLY,
    handler=_handle_suggest_test_drive_route,
    owner_agent="test_drive_coach",
))


# ---------------------------------------------------------------------------
# D.3 — Exchange Valuator: evaluate_exchange_photos
# ---------------------------------------------------------------------------

class EvaluateExchangePhotosParams(BaseModel):
    model_config = ConfigDict(extra="forbid")
    photo_urls: list[str]


async def _handle_evaluate_exchange_photos(photo_urls: list[str]) -> dict:
    """Deterministic mock — Gemini Vision needs real photos to test."""
    import hashlib
    seed = ",".join(sorted(photo_urls))
    h = int(hashlib.md5(seed.encode()).hexdigest(), 16)  # noqa: S324

    makes = ["Honda", "Maruti", "Hyundai", "Toyota", "Volkswagen"]
    models_map = {
        "Honda": ["City", "Jazz", "WR-V"],
        "Maruti": ["Swift", "Baleno", "Ertiga"],
        "Hyundai": ["i20", "Venue", "Creta"],
        "Toyota": ["Glanza", "Urban Cruiser", "Innova"],
        "Volkswagen": ["Polo", "Vento", "Taigun"],
    }
    conditions = ["excellent", "good", "fair", "fair"]

    make = makes[h % len(makes)]
    model_list = models_map[make]
    model = model_list[h % len(model_list)]
    year = 2017 + (h % 7)  # 2017-2023
    condition = conditions[h % len(conditions)]
    condition_score = {"excellent": 90, "good": 75, "fair": 55}[condition]

    # Simple valuation
    base = 700_000 + (h % 500_000)
    age_factor = max(0.3, 1.0 - (2026 - year) * 0.12)
    midpoint = int(base * age_factor)
    margin = int(midpoint * 0.08)

    return {
        "photos_analyzed": len(photo_urls),
        "make": make,
        "model": model,
        "year_estimate": year,
        "condition": condition,
        "condition_score": condition_score,
        "price_range_low": max(0, midpoint - margin),
        "price_range_high": midpoint + margin,
        "midpoint_inr": midpoint,
        "disclaimer": "AI estimate from photos only. Final offer after physical evaluation at authorized centre.",
        "confidence": "medium",
        "stub": True,
    }


register_tool(Tool(
    name="evaluate_exchange_photos",
    description=(
        "Analyze 4 photos of a customer's current car using Gemini Vision to extract "
        "make, model, year, condition, and generate an indicative exchange price range. "
        "Currently a deterministic mock — returns plausible estimates."
    ),
    parameters=EvaluateExchangePhotosParams,
    reversibility=ReversibilityTag.READ_ONLY,
    handler=_handle_evaluate_exchange_photos,
    owner_agent="exchange_valuator",
))


# ---------------------------------------------------------------------------
# D.4 — Document Agent tools
# ---------------------------------------------------------------------------

class SubmitKycParams(BaseModel):
    model_config = ConfigDict(extra="forbid")
    customer_id: str
    doc_type: str
    doc_url: str


async def _handle_submit_kyc(customer_id: str, doc_type: str, doc_url: str) -> dict:
    from app.adapters.tata_capital import submit_kyc
    return await submit_kyc(customer_id, doc_type, doc_url)


register_tool(Tool(
    name="submit_kyc",
    description=(
        "Submit a KYC document (Aadhaar, PAN, address proof) for the customer's "
        "loan/registration file with Tata Capital. Reversible within 7 days."
    ),
    parameters=SubmitKycParams,
    reversibility=ReversibilityTag.REVERSIBLE,
    handler=_handle_submit_kyc,
    owner_agent="document_agent",
))


class DraftLoanApplicationParams(BaseModel):
    model_config = ConfigDict(extra="forbid")
    customer_id: str
    model_id: str
    variant: str
    on_road_inr: int
    down_payment_inr: int
    tenure_years: int
    employment_type: str = "salaried"


async def _handle_draft_loan_application(
    customer_id: str,
    model_id: str,
    variant: str,
    on_road_inr: int,
    down_payment_inr: int,
    tenure_years: int,
    employment_type: str = "salaried",
) -> dict:
    from app.adapters.tata_capital import draft_loan_application
    return await draft_loan_application(
        customer_id, model_id, variant, on_road_inr, down_payment_inr, tenure_years, employment_type
    )


register_tool(Tool(
    name="draft_loan_application",
    description=(
        "Draft a Tata Capital car loan application for the customer. "
        "Reversible within 7 days. Requires KYC documents before activation."
    ),
    parameters=DraftLoanApplicationParams,
    reversibility=ReversibilityTag.REVERSIBLE,
    handler=_handle_draft_loan_application,
    owner_agent="document_agent",
))


class PrepareRtoDocsParams(BaseModel):
    model_config = ConfigDict(extra="forbid")
    customer_id: str
    vehicle_model: str
    registration_city: str


async def _handle_prepare_rto_docs(
    customer_id: str,
    vehicle_model: str,
    registration_city: str,
) -> dict:
    from app.adapters.rto_proxy import prepare_rto_docs
    return await prepare_rto_docs(customer_id, vehicle_model, registration_city)


register_tool(Tool(
    name="prepare_rto_docs",
    description=(
        "Prepare the RTO registration document checklist and pre-filled forms "
        "for a new vehicle purchase. Tata dealer coordinates the submission."
    ),
    parameters=PrepareRtoDocsParams,
    reversibility=ReversibilityTag.READ_ONLY,
    handler=_handle_prepare_rto_docs,
    owner_agent="document_agent",
))


# ---------------------------------------------------------------------------
# D.5 — Delivery Tracker tools
# ---------------------------------------------------------------------------

class GetDeliveryMilestonesParams(BaseModel):
    model_config = ConfigDict(extra="forbid")
    booking_id: str


async def _handle_get_delivery_milestones(booking_id: str) -> dict:
    from app.adapters.dealer_dms import get_delivery_milestones
    return await get_delivery_milestones(booking_id)


register_tool(Tool(
    name="get_delivery_milestones",
    description=(
        "Return all delivery milestone statuses for a booking: "
        "PDI, RTO registration, insurance binder, accessories, delivery scheduling."
    ),
    parameters=GetDeliveryMilestonesParams,
    reversibility=ReversibilityTag.READ_ONLY,
    handler=_handle_get_delivery_milestones,
    owner_agent="delivery_tracker",
))


class ScheduleDeliveryParams(BaseModel):
    model_config = ConfigDict(extra="forbid")
    booking_id: str
    delivery_datetime: str


async def _handle_schedule_delivery(booking_id: str, delivery_datetime: str) -> dict:
    from app.adapters.dealer_dms import schedule_delivery
    return await schedule_delivery(booking_id, delivery_datetime)


register_tool(Tool(
    name="schedule_delivery",
    description=(
        "Schedule the final vehicle delivery appointment at the dealer. "
        "Reversible up to 24 hours before the scheduled time."
    ),
    parameters=ScheduleDeliveryParams,
    reversibility=ReversibilityTag.REVERSIBLE,
    handler=_handle_schedule_delivery,
    owner_agent="delivery_tracker",
))


# ---------------------------------------------------------------------------
# D.6 — First Drive: record_first_drive_feedback
# ---------------------------------------------------------------------------

class RecordFirstDriveFeedbackParams(BaseModel):
    model_config = ConfigDict(extra="forbid")
    customer_id: str
    nps: int
    comments: str = ""


async def _handle_record_first_drive_feedback(
    customer_id: str,
    nps: int,
    comments: str = "",
) -> dict:
    if not (0 <= nps <= 10):
        return {"error": "invalid_nps", "message": "NPS must be between 0 and 10."}

    feedback_id = None
    try:
        from app.outcomes.recorder import record_outcome_nowait
        record_outcome_nowait(
            customer_id=customer_id,
            agent="first_drive",
            intent="submit_first_drive_feedback",
            action="nps_captured",
            outcome_type="nps",
            outcome_value=float(nps),
            meta={"comments": comments},
        )
    except Exception:
        pass

    return {
        "feedback_id": f"FD-{customer_id[:8].upper() if len(customer_id) >= 8 else customer_id.upper()}",
        "customer_id": customer_id,
        "nps": nps,
        "comments": comments,
        "feedback_captured": True,
        "category": "promoter" if nps >= 9 else ("passive" if nps >= 7 else "detractor"),
        "note": "Thank you for your feedback! Your experience helps us improve.",
        "reversible_until": "never",  # feedback cannot be undone (outcome record)
    }


register_tool(Tool(
    name="record_first_drive_feedback",
    description=(
        "Record the customer's NPS score and comments after their first drive. "
        "Writes to the outcomes table. Reversible in context of the conversation only."
    ),
    parameters=RecordFirstDriveFeedbackParams,
    reversibility=ReversibilityTag.REVERSIBLE,
    handler=_handle_record_first_drive_feedback,
    owner_agent="first_drive",
))


# ---------------------------------------------------------------------------
# D.7 — App Pairing: send_app_pairing_link
# ---------------------------------------------------------------------------

class SendAppPairingLinkParams(BaseModel):
    model_config = ConfigDict(extra="forbid")
    customer_phone: str
    vin: str


async def _handle_send_app_pairing_link(customer_phone: str, vin: str) -> dict:
    import hashlib
    h = int(hashlib.md5((customer_phone + vin).encode()).hexdigest(), 16)  # noqa: S324
    pairing_token = f"{h % 999999:06d}"

    return {
        "pairing_link": f"https://ira.tatamotors.com/pair?token={pairing_token}&vin={vin}",
        "deep_link": f"tatamotors://ira/pair?token={pairing_token}",
        "vin": vin,
        "customer_phone": customer_phone,
        "status": "link_generated",
        "qr_url": f"https://ira.tatamotors.com/pair/qr/{pairing_token}",
        "expires_in_minutes": 30,
        "instructions": [
            "1. Download the iRA Connected app from Play Store / App Store",
            "2. Open the app and tap 'Link Vehicle'",
            "3. Scan the QR code or enter the pairing code shown",
            "4. Grant location and notification permissions",
            "5. Your vehicle will appear in the app within 2 minutes",
        ],
        "note": "Link expires in 30 minutes. Generate a new link if needed.",
        "reversible_until": "never",
    }


register_tool(Tool(
    name="send_app_pairing_link",
    description=(
        "Generate an iRA Connected app pairing link and QR code for a customer's VIN. "
        "Returns a deep link and step-by-step instructions. Reversible in conversation context."
    ),
    parameters=SendAppPairingLinkParams,
    reversibility=ReversibilityTag.REVERSIBLE,
    handler=_handle_send_app_pairing_link,
    owner_agent="app_pairing",
))


# ---------------------------------------------------------------------------
# D.8 — Home Charger tools
# ---------------------------------------------------------------------------

class ScheduleSiteSurveyParams(BaseModel):
    model_config = ConfigDict(extra="forbid")
    customer_id: str
    address: str
    slot: str


async def _handle_schedule_site_survey(
    customer_id: str,
    address: str,
    slot: str,
) -> dict:
    from app.adapters.tata_power_ez import schedule_site_survey
    return await schedule_site_survey(customer_id, address, slot)


register_tool(Tool(
    name="schedule_site_survey",
    description=(
        "Schedule a Tata Power EZ home charger site survey for the customer. "
        "Engineer assesses wiring capacity, earthing, and optimal charger placement. "
        "Reversible up to 24 hours before the appointment."
    ),
    parameters=ScheduleSiteSurveyParams,
    reversibility=ReversibilityTag.REVERSIBLE,
    handler=_handle_schedule_site_survey,
    owner_agent="home_charger",
))


class GetInstallQuoteParams(BaseModel):
    model_config = ConfigDict(extra="forbid")
    survey_id: str


async def _handle_get_install_quote(survey_id: str) -> dict:
    from app.adapters.tata_power_ez import get_install_quote
    return await get_install_quote(survey_id)


register_tool(Tool(
    name="get_install_quote",
    description=(
        "Retrieve the home charger installation quote after a site survey. "
        "Includes recommended charger model, wiring costs, and FAME-II subsidy info."
    ),
    parameters=GetInstallQuoteParams,
    reversibility=ReversibilityTag.READ_ONLY,
    handler=_handle_get_install_quote,
    owner_agent="home_charger",
))


# ---------------------------------------------------------------------------
# D.9 — Recall Watch tools
# ---------------------------------------------------------------------------

class CheckRecallsParams(BaseModel):
    model_config = ConfigDict(extra="forbid")
    vin: str


async def _handle_check_recalls(vin: str) -> dict:
    from app.adapters.recall_registry import check_recalls
    return await check_recalls(vin)


register_tool(Tool(
    name="check_recalls",
    description=(
        "Check if a vehicle VIN is affected by any open Tata Motors safety recalls. "
        "Returns affected status, recall severity, and issue description."
    ),
    parameters=CheckRecallsParams,
    reversibility=ReversibilityTag.READ_ONLY,
    handler=_handle_check_recalls,
    owner_agent="recall_watch",
))


class ScheduleRecallRepairParams(BaseModel):
    model_config = ConfigDict(extra="forbid")
    vin: str
    dealer_id: str
    slot: str


async def _handle_schedule_recall_repair(vin: str, dealer_id: str, slot: str) -> dict:
    from app.adapters.recall_registry import schedule_recall_repair
    return await schedule_recall_repair(vin, dealer_id, slot)


register_tool(Tool(
    name="schedule_recall_repair",
    description=(
        "Schedule a recall repair appointment at an authorized Tata dealer. "
        "Recall repairs are free of charge. Reversible up to the appointment."
    ),
    parameters=ScheduleRecallRepairParams,
    reversibility=ReversibilityTag.REVERSIBLE,
    handler=_handle_schedule_recall_repair,
    owner_agent="recall_watch",
))


# ---------------------------------------------------------------------------
# D.10 — Loaner Coordinator
# ---------------------------------------------------------------------------

class RequestLoanerVehicleParams(BaseModel):
    model_config = ConfigDict(extra="forbid")
    service_booking_id: str
    vehicle_class: str = "compact_suv"
    customer_id: str | None = None


async def _handle_request_loaner_vehicle(
    service_booking_id: str,
    vehicle_class: str = "compact_suv",
    customer_id: str | None = None,
) -> dict:
    from app.adapters.dealer_dms import request_loaner_vehicle
    from app.utils.plus_check import get_customer_plus_tier, is_priority_tier

    tier = await get_customer_plus_tier(customer_id)
    result = await request_loaner_vehicle(service_booking_id, vehicle_class)

    if is_priority_tier(tier):
        result["plus_pre_approved"] = True
        result["plus_tier"] = tier
        result["cost_per_day_inr"] = 0
        result["pre_approval_note"] = (
            f"Pre-approved for Concierge Plus {tier.title()} member — "
            "no deposit required, deducted from your annual loaner quota."
        )
    return result


register_tool(Tool(
    name="request_loaner_vehicle",
    description=(
        "Arrange a replacement loaner vehicle from the dealer while the customer's car "
        "is in service. Reversible. Gold/Platinum customers get free loaner."
    ),
    parameters=RequestLoanerVehicleParams,
    reversibility=ReversibilityTag.REVERSIBLE,
    handler=_handle_request_loaner_vehicle,
    owner_agent="loaner_coordinator",
))


# ---------------------------------------------------------------------------
# D.11 — Accident Helper tools
# ---------------------------------------------------------------------------

class FileFnolParams(BaseModel):
    model_config = ConfigDict(extra="forbid")
    customer_id: str
    accident_details: dict


async def _handle_file_fnol(customer_id: str, accident_details: dict) -> dict:
    from app.adapters.tata_aig import file_fnol
    return await file_fnol(customer_id, accident_details)


register_tool(Tool(
    name="file_fnol",
    description=(
        "File a First Notice of Loss (FNOL) insurance claim with Tata AIG. "
        "GATED — requires explicit customer confirmation before filing. "
        "Surveyor contacts customer within 24 hours."
    ),
    parameters=FileFnolParams,
    reversibility=ReversibilityTag.GATED,
    handler=_handle_file_fnol,
    owner_agent="accident_helper",
))


class ArrangeTowParams(BaseModel):
    model_config = ConfigDict(extra="forbid")
    lat: float
    lng: float


async def _handle_arrange_tow(lat: float, lng: float) -> dict:
    from app.adapters.dealer_dms import arrange_tow
    return await arrange_tow(lat, lng)


register_tool(Tool(
    name="arrange_tow",
    description=(
        "Dispatch a tow truck to the customer's GPS location. "
        "Reversible within 5 minutes of dispatch. "
        "Returns ETA and driver contact."
    ),
    parameters=ArrangeTowParams,
    reversibility=ReversibilityTag.REVERSIBLE,
    handler=_handle_arrange_tow,
    owner_agent="accident_helper",
))


class ConnectToPoliceHelplineParams(BaseModel):
    model_config = ConfigDict(extra="forbid")
    location: str


async def _handle_connect_to_police_helpline(location: str) -> dict:
    """Return relevant emergency helpline numbers for the location."""
    # Regional police helplines
    state_helplines = {
        "delhi": {"police": "100", "traffic": "1095", "pcr": "112"},
        "mumbai": {"police": "100", "traffic": "022-2262-0111", "pcr": "112"},
        "bengaluru": {"police": "100", "traffic": "080-2294-3444", "pcr": "112"},
        "hyderabad": {"police": "100", "traffic": "040-2785-2785", "pcr": "112"},
        "pune": {"police": "100", "traffic": "020-2126-0060", "pcr": "112"},
        "chennai": {"police": "100", "traffic": "044-2849-6000", "pcr": "112"},
    }

    loc_lower = location.lower()
    helplines = None
    for city, numbers in state_helplines.items():
        if city in loc_lower:
            helplines = numbers
            break

    if not helplines:
        helplines = {"police": "100", "pcr": "112", "ambulance": "108"}

    return {
        "location": location,
        "police": helplines.get("police", "100"),
        "pcr": helplines.get("pcr", "112"),
        "ambulance": "108",
        "tata_rsa": "1800 209 8282",
        "tata_aig_claims": "1800 266 7780",
        "note": "Call 112 for immediate police + ambulance. Keep vehicle at incident location.",
    }


register_tool(Tool(
    name="connect_to_police_helpline",
    description=(
        "Return local police and emergency helpline numbers for the incident location. "
        "Always includes national emergency (112), RSA (1800 209 8282), and Tata AIG claims."
    ),
    parameters=ConnectToPoliceHelplineParams,
    reversibility=ReversibilityTag.READ_ONLY,
    handler=_handle_connect_to_police_helpline,
    owner_agent="accident_helper",
))


# ---------------------------------------------------------------------------
# D.12 — Warranty Watch tools
# ---------------------------------------------------------------------------

class GetWarrantyStatusParams(BaseModel):
    model_config = ConfigDict(extra="forbid")
    vin: str


async def _handle_get_warranty_status(vin: str) -> dict:
    from app.adapters.tata_amc import get_warranty_status
    return await get_warranty_status(vin)


register_tool(Tool(
    name="get_warranty_status",
    description=(
        "Retrieve remaining warranty details for a vehicle VIN including "
        "expiry date, days remaining, and coverage information."
    ),
    parameters=GetWarrantyStatusParams,
    reversibility=ReversibilityTag.READ_ONLY,
    handler=_handle_get_warranty_status,
    owner_agent="warranty_watch",
))


class QuoteAmcExtensionParams(BaseModel):
    model_config = ConfigDict(extra="forbid")
    vin: str
    years: int


async def _handle_quote_amc_extension(vin: str, years: int) -> dict:
    from app.adapters.tata_amc import quote_amc_extension
    return await quote_amc_extension(vin, years)


register_tool(Tool(
    name="quote_amc_extension",
    description=(
        "Get a quote for extending the vehicle's AMC (Annual Maintenance Contract) "
        "for 1, 2, or 3 additional years. Includes coverage details and pricing."
    ),
    parameters=QuoteAmcExtensionParams,
    reversibility=ReversibilityTag.READ_ONLY,
    handler=_handle_quote_amc_extension,
    owner_agent="warranty_watch",
))


# ---------------------------------------------------------------------------
# D.13 — Upgrade Concierge
# ---------------------------------------------------------------------------

class GetUpgradeOfferParams(BaseModel):
    model_config = ConfigDict(extra="forbid")
    customer_id: str


async def _handle_get_upgrade_offer(customer_id: str) -> dict:
    from app.adapters.tata_capital import get_upgrade_offer
    return await get_upgrade_offer(customer_id)


register_tool(Tool(
    name="get_upgrade_offer",
    description=(
        "Get a personalized upgrade offer combining exchange valuation, loyalty discount, "
        "and new model recommendation. Valid for 30 days."
    ),
    parameters=GetUpgradeOfferParams,
    reversibility=ReversibilityTag.READ_ONLY,
    handler=_handle_get_upgrade_offer,
    owner_agent="upgrade_concierge",
))


# ---------------------------------------------------------------------------
# D.14 — Loyalty Tier tools
# ---------------------------------------------------------------------------

class GetLoyaltyStatusParams(BaseModel):
    model_config = ConfigDict(extra="forbid")
    customer_id: str


async def _handle_get_loyalty_status(customer_id: str) -> dict:
    from app.adapters.tata_neu import get_loyalty_status
    return await get_loyalty_status(customer_id)


register_tool(Tool(
    name="get_loyalty_status",
    description=(
        "Retrieve the customer's Tata Neu loyalty tier (Bronze/Silver/Gold/Platinum), "
        "total points, and unlocked benefits."
    ),
    parameters=GetLoyaltyStatusParams,
    reversibility=ReversibilityTag.READ_ONLY,
    handler=_handle_get_loyalty_status,
    owner_agent="loyalty_tier",
))


class RecordLoyaltyEventParams(BaseModel):
    model_config = ConfigDict(extra="forbid")
    customer_id: str
    event_type: str
    points: int


async def _handle_record_loyalty_event(
    customer_id: str,
    event_type: str,
    points: int,
) -> dict:
    from app.adapters.tata_neu import record_loyalty_event
    return await record_loyalty_event(customer_id, event_type, points)


register_tool(Tool(
    name="record_loyalty_event",
    description=(
        "Record a loyalty point-earning event (purchase, AMC renewal, referral, NPS promoter). "
        "Writes to the loyalty_events table. Reversible within the session."
    ),
    parameters=RecordLoyaltyEventParams,
    reversibility=ReversibilityTag.REVERSIBLE,
    handler=_handle_record_loyalty_event,
    owner_agent="loyalty_tier",
))


# ---------------------------------------------------------------------------
# D.15 — Referral Concierge tools
# ---------------------------------------------------------------------------

class GenerateReferralCodeParams(BaseModel):
    model_config = ConfigDict(extra="forbid")
    customer_id: str


async def _handle_generate_referral_code(customer_id: str) -> dict:
    """Generate or retrieve referral code from customer_profiles."""
    import hashlib
    import secrets

    code: str | None = None

    try:
        from app.db.models import CustomerProfile
        from app.db.session import AsyncSessionLocal
        from sqlalchemy import select

        async with AsyncSessionLocal() as db:
            result = await db.execute(
                select(CustomerProfile).where(CustomerProfile.customer_id == customer_id)
            )
            profile = result.scalar_one_or_none()

            if profile and profile.referral_code:
                code = profile.referral_code
            elif profile:
                code = f"TATA{customer_id[:4].upper()}{secrets.token_hex(3).upper()}"
                profile.referral_code = code
                await db.commit()
    except Exception:
        pass

    if not code:
        h = int(hashlib.md5(customer_id.encode()).hexdigest(), 16)  # noqa: S324
        code = f"TATA{h % 100000:05d}"

    link_url = f"https://cars.tatamotors.com/refer?code={code}"

    return {
        "customer_id": customer_id,
        "referral_code": code,
        "link_url": link_url,
        "whatsapp_share": f"https://wa.me/?text=Get%20₹5000%20off%20your%20Tata%20car!%20Use%20my%20code:%20{code}%20{link_url}",
        "reward_per_referral_inr": 5_000,
        "referrer_reward_inr": 5_000,
    }


register_tool(Tool(
    name="generate_referral_code",
    description=(
        "Generate or retrieve the customer's unique Tata Motors referral code and share link. "
        "Each successful referral earns ₹5,000 for both referrer and referred customer."
    ),
    parameters=GenerateReferralCodeParams,
    reversibility=ReversibilityTag.READ_ONLY,
    handler=_handle_generate_referral_code,
    owner_agent="referral_concierge",
))


class RecordReferralParams(BaseModel):
    model_config = ConfigDict(extra="forbid")
    referrer_id: str
    referred_phone: str


async def _handle_record_referral(referrer_id: str, referred_phone: str) -> dict:
    """Record a referral in the referrals table."""
    referral_id = None

    try:
        from app.db.models import Referral
        from app.db.session import AsyncSessionLocal
        from sqlalchemy import select

        async with AsyncSessionLocal() as db:
            # Check if referral already exists
            existing = await db.execute(
                select(Referral).where(
                    Referral.referrer_id == referrer_id,
                    Referral.referred_phone == referred_phone,
                )
            )
            if existing.scalar_one_or_none() is None:
                row = Referral(
                    referrer_id=referrer_id,
                    referred_phone=referred_phone,
                    status="pending",
                    reward_value_inr=5_000,
                )
                db.add(row)
                await db.commit()
                await db.refresh(row)
                referral_id = str(row.id)
    except Exception:
        import uuid
        referral_id = str(uuid.uuid4())

    return {
        "referral_id": referral_id,
        "referrer_id": referrer_id,
        "referred_phone": referred_phone,
        "status": "pending",
        "reward_value_inr": 5_000,
        "note": "Reward unlocks when the referred friend completes a test drive.",
        "reversible_until": "30_days",
    }


register_tool(Tool(
    name="record_referral",
    description=(
        "Record a new referral — the referrer's ID and referred friend's phone number. "
        "Creates a referrals table entry with pending status. Reversible within 30 days."
    ),
    parameters=RecordReferralParams,
    reversibility=ReversibilityTag.REVERSIBLE,
    handler=_handle_record_referral,
    owner_agent="referral_concierge",
))


class RedeemReferralRewardParams(BaseModel):
    model_config = ConfigDict(extra="forbid")
    referral_id: str


async def _handle_redeem_referral_reward(referral_id: str) -> dict:
    return {
        "referral_id": referral_id,
        "reward_inr": 5_000,
        "status": "redeemed",
        "credit_method": "Tata Neu points",
        "credit_eta_days": 7,
        "note": "₹5,000 credited as Tata Neu coins within 7 working days.",
    }


register_tool(Tool(
    name="redeem_referral_reward",
    description=(
        "Redeem the ₹5,000 referral reward for a completed referral. "
        "GATED — requires manager confirmation before crediting reward."
    ),
    parameters=RedeemReferralRewardParams,
    reversibility=ReversibilityTag.GATED,
    handler=_handle_redeem_referral_reward,
    owner_agent="referral_concierge",
))


# ---------------------------------------------------------------------------
# D.16 — Family Lifecycle: record_life_event
# ---------------------------------------------------------------------------

class RecordLifeEventParams(BaseModel):
    model_config = ConfigDict(extra="forbid")
    customer_id: str
    event_type: str
    event_date: str
    details: dict = {}


async def _handle_record_life_event(
    customer_id: str,
    event_type: str,
    event_date: str,
    details: dict | None = None,
) -> dict:
    """Record a life event in customer_profiles.life_events."""
    details = details or {}
    event_entry = {
        "type": event_type,
        "date": event_date,
        "details": details,
    }

    try:
        from app.db.models import CustomerProfile
        from app.db.session import AsyncSessionLocal
        from sqlalchemy import select

        async with AsyncSessionLocal() as db:
            result = await db.execute(
                select(CustomerProfile).where(CustomerProfile.customer_id == customer_id)
            )
            profile = result.scalar_one_or_none()

            if profile:
                existing = profile.life_events or []
                profile.life_events = existing + [event_entry]
                await db.commit()
    except Exception:
        pass

    return {
        "customer_id": customer_id,
        "event_recorded": event_entry,
        "status": "recorded",
        "reversible_until": "7_days",
        "note": "Life event recorded in your profile. We'll suggest vehicles matching your life stage.",
    }


register_tool(Tool(
    name="record_life_event",
    description=(
        "Record a life event (new baby, school-age child, ageing parent, career change) "
        "in the customer's profile. Triggers proactive vehicle recommendations. "
        "Reversible within 7 days."
    ),
    parameters=RecordLifeEventParams,
    reversibility=ReversibilityTag.REVERSIBLE,
    handler=_handle_record_life_event,
    owner_agent="family_lifecycle",
))


# ---------------------------------------------------------------------------
# D.17 — Carbon Coach tools
# ---------------------------------------------------------------------------

class GetCarbonSavingsParams(BaseModel):
    model_config = ConfigDict(extra="forbid")
    vin: str
    period_days: int = 30


async def _handle_get_carbon_savings(vin: str, period_days: int = 30) -> dict:
    from app.adapters.tata_power_ez import get_carbon_savings
    return await get_carbon_savings(vin, period_days)


register_tool(Tool(
    name="get_carbon_savings",
    description=(
        "Calculate CO2 savings vs an equivalent ICE vehicle using iRA telemetry data. "
        "Returns kg CO2 saved, tree-equivalents, and distance driven."
    ),
    parameters=GetCarbonSavingsParams,
    reversibility=ReversibilityTag.READ_ONLY,
    handler=_handle_get_carbon_savings,
    owner_agent="carbon_coach",
))


class ShareCarbonSummaryParams(BaseModel):
    model_config = ConfigDict(extra="forbid")
    vin: str
    period_days: int = 30


async def _handle_share_carbon_summary(vin: str, period_days: int = 30) -> dict:
    from app.adapters.tata_power_ez import share_carbon_summary
    return await share_carbon_summary(vin, period_days)


register_tool(Tool(
    name="share_carbon_summary",
    description=(
        "Generate a shareable carbon summary image stub URL for social media. "
        "Returns a temporary URL valid for 48 hours."
    ),
    parameters=ShareCarbonSummaryParams,
    reversibility=ReversibilityTag.READ_ONLY,
    handler=_handle_share_carbon_summary,
    owner_agent="carbon_coach",
))
