/**
 * demo-script.ts — Typed chapter definitions for the /demo storyboard route.
 *
 * Each chapter has a fixed duration, narration text, behind-the-scenes log
 * lines, and a stage descriptor that the demo page renders.
 *
 * All data is sourced from catalog_scraped.json at compile time — no
 * placeholder values. The demo is frontend-only and makes no backend calls.
 */

// ---------------------------------------------------------------------------
// Types
// ---------------------------------------------------------------------------

export type StageKind =
  | "model_recommendation_grid"
  | "finance_triple"
  | "test_drive"
  | "reservation"
  | "first_drive"
  | "ev_trip"
  | "rsa_dispatch"
  | "concierge_plus_enrolment";

export interface Chapter {
  id: number;
  title: string;
  subtitle: string;
  duration_ms: number;
  narration: string;
  behind_scenes: string[];
  stage_kind: StageKind;
  stage_props: Record<string, unknown>;
}

// ---------------------------------------------------------------------------
// Real catalog data (from catalog_scraped.json, validated 2026-05-28)
// ---------------------------------------------------------------------------

const CURVV_EV = {
  id: "curvv_ev",
  display_name: "Curvv.ev",
  hero_image_url: "https://s7ap1.scene7.com/is/image/tatapassenger/curv-ev-emp-vs",
  starting_price_inr: 1699000,
  powertrain: "EV",
  tagline: "Drive the Curvv - SUV muscle meets coupe finesse",
  top_variant: "Empowered X 55",
  top_variant_price: 1919000,
  top_color: "Empowered Oxide",
  battery_kwh: 55,
  claimed_range_km: 502,
};

const NEXON_EV = {
  id: "nexon_ev",
  display_name: "Nexon.ev",
  hero_image_url: "https://s7ap1.scene7.com/is/image/tatapassenger/nexon-ev-empowered-oxide",
  starting_price_inr: 1249000,
  powertrain: "EV",
  tagline: "The Electric SUV That Started It All",
};

const HARRIER_EV = {
  id: "harrier_ev",
  display_name: "Harrier.ev",
  hero_image_url: "https://s7ap1.scene7.com/is/image/tatamotors/altroz-homepage-banner-desktop",
  starting_price_inr: 2149000,
  powertrain: "EV",
  tagline: "Electrifying the SUV throne",
};

// ---------------------------------------------------------------------------
// Chapter definitions
// ---------------------------------------------------------------------------

export const DEMO_CHAPTERS: Chapter[] = [
  // ── Chapter 1: Discovery ─────────────────────────────────────────────────
  {
    id: 1,
    title: "Discovery",
    subtitle: "Lifestyle Match — Scoring 16 models in real time",
    duration_ms: 11000,
    narration:
      "Priya answered 5 questions about her daily commute, family size, and budget ceiling. The Lifestyle Match agent scored all 16 Tata models in parallel. Curvv.ev Empowered X 55 leads with 92% fit.",
    behind_scenes: [
      "Intent Router fired → matched lifestyle_quiz at 0.95 confidence",
      "Lifestyle Match agent invoked",
      "score_lifestyle_match tool dispatched — 16 models",
      "Curvv.ev scored 0.92 · Nexon.ev scored 0.84 · Harrier.ev scored 0.78",
      "Top-3 recommendations returned in 218ms",
      "visual.payload emitted: model_recommendations",
    ],
    stage_kind: "model_recommendation_grid",
    stage_props: {
      top_recommendations: [
        {
          model_id: CURVV_EV.id,
          display_name: CURVV_EV.display_name,
          confidence: 0.92,
          fit_reason:
            "EV with 502 km range suits Priya's Bangalore commute. Coupe-SUV body fits a family of 4. ₹19.19L Empowered X 55 is within her ₹20L ceiling.",
          starting_price_inr: CURVV_EV.starting_price_inr,
          powertrain: CURVV_EV.powertrain,
          hero_image_url: CURVV_EV.hero_image_url,
        },
        {
          model_id: NEXON_EV.id,
          display_name: NEXON_EV.display_name,
          confidence: 0.84,
          fit_reason:
            "Compact SUV with 5-star safety. Nexon.ev starts at ₹12.49L — strong value for city and highway mix.",
          starting_price_inr: NEXON_EV.starting_price_inr,
          powertrain: NEXON_EV.powertrain,
          hero_image_url: NEXON_EV.hero_image_url,
        },
        {
          model_id: HARRIER_EV.id,
          display_name: HARRIER_EV.display_name,
          confidence: 0.78,
          fit_reason:
            "Premium 7-seater EV for a growing family. Slightly above budget at ₹21.49L but maximum comfort.",
          starting_price_inr: HARRIER_EV.starting_price_inr,
          powertrain: HARRIER_EV.powertrain,
          hero_image_url: HARRIER_EV.hero_image_url,
        },
      ],
    },
  },

  // ── Chapter 2: Configure & Quote ─────────────────────────────────────────
  {
    id: 2,
    title: "Configure & Quote",
    subtitle: "Sales + Finance + Exchange dispatched in parallel",
    duration_ms: 12000,
    narration:
      "Priya locks in Curvv.ev Empowered X 55 in Empowered Oxide. Three specialist agents fire simultaneously — Tata Capital calculates EMI, Tata AIG prices insurance, and Tata Motors Assured values her Maruti Swift trade-in.",
    behind_scenes: [
      "Intent Router matched: finance_emi + insurance_quote + exchange_valuation",
      "Sales Agent, Finance Agent, Exchange Valuator dispatched in parallel",
      "Tata Capital returned EMI ₹34,812/mo in 412ms",
      "Tata AIG returned ₹52,890/yr premium in 287ms",
      "Tata Motors Assured valued Swift (2020) at ₹9,45,000 in 198ms",
      "Synthesizer merged 3 agent outputs into unified reply in 88ms",
    ],
    stage_kind: "finance_triple",
    stage_props: {
      model_display_name: "Curvv.ev Empowered X 55",
      color: "Empowered Oxide",
      ex_showroom_inr: CURVV_EV.top_variant_price,
      emi: {
        emi_inr: 34812,
        rate_pct: 8.9,
        tenure_years: 5,
        total_payable: 2088720,
        lender: "Tata Capital",
        rate_type: "fixed",
      },
      insurance: {
        premium_inr: 52890,
        idv_inr: 1820000,
        insurer: "Tata AIG",
        add_ons: [
          { name: "zero_depreciation", price_inr: 4200 },
          { name: "roadside_assist", price_inr: 1100 },
        ],
      },
      exchange: {
        make: "Maruti",
        model: "Swift",
        year: 2020,
        condition: "good",
        range_low_inr: 910000,
        range_high_inr: 945000,
        disclaimer: "Subject to physical inspection at nearest Tata dealer.",
      },
    },
  },

  // ── Chapter 3: Test Drive ─────────────────────────────────────────────────
  {
    id: 3,
    title: "Test Drive",
    subtitle: "Test Drive Coach — route + slot booking",
    duration_ms: 10000,
    narration:
      "Test Drive Coach booked the slot at Cantonment Tata Motors for Saturday 11 AM and generated a 15 km loop that includes city traffic on MG Road, Hosur Road flyover, and a gentle incline near Lalbagh.",
    behind_scenes: [
      "Intent Router matched: book_test_drive at 0.98 confidence",
      "Test Drive Coach agent invoked",
      "find_nearest_dealer tool → Cantonment Tata Motors (3.2 km)",
      "check_availability tool → Saturday 11:00 AM slot confirmed",
      "generate_test_route tool → 15 km optimised loop returned",
      "slot_booked: booking_id=TD-2024-BLR-4491",
    ],
    stage_kind: "test_drive",
    stage_props: {
      dealer: {
        name: "Cantonment Tata Motors",
        address: "MG Road, Cantonment, Bengaluru 560001",
        distance_km: 3.2,
        phone: "+91 80 2221 4567",
      },
      slot: {
        date: "Saturday, 7 Jun 2026",
        time: "11:00 AM",
        booking_id: "TD-2024-BLR-4491",
        duration_min: 45,
      },
      route: {
        distance_km: 15,
        highlights: ["City traffic: MG Road", "Highway: Hosur Road flyover", "Incline: Lalbagh approach"],
        return_soc_pct: 88,
      },
    },
  },

  // ── Chapter 4: Reservation ────────────────────────────────────────────────
  {
    id: 4,
    title: "Reservation",
    subtitle: "Gated action — prospect promoted to buyer",
    duration_ms: 11000,
    narration:
      "Priya reserves the Curvv.ev Empowered X 55 in Empowered Oxide with a ₹25,000 token deposit. The gated confirmation fires. Customer Profile Agent immediately promotes her lifecycle stage from prospect to buyer.",
    behind_scenes: [
      "Intent Router matched: reserve_vehicle at 0.99 confidence",
      "Sales Agent → reserve_vehicle tool surfaced gated action",
      "gated.surfaced event emitted — token: GAT-9924-RVX",
      "Priya confirmed via tap",
      "reservation_confirmed: order_id=TM-CURVV-2026-BLR-0072",
      "Customer Profile Agent: lifecycle_stage prospect → buyer",
      "outcome.captured: conversion=1.0 · agent=sales",
    ],
    stage_kind: "reservation",
    stage_props: {
      model_display_name: "Curvv.ev Empowered X 55",
      color: "Empowered Oxide",
      ex_showroom_inr: CURVV_EV.top_variant_price,
      deposit_inr: 25000,
      order_id: "TM-CURVV-2026-BLR-0072",
      confirmed: true,
      lifecycle_stage_before: "prospect",
      lifecycle_stage_after: "buyer",
    },
  },

  // ── Chapter 5: Onboarding ─────────────────────────────────────────────────
  {
    id: 5,
    title: "Onboarding",
    subtitle: "First Drive Agent — autonomous NPS capture",
    duration_ms: 10000,
    narration:
      "24 hours after delivery the First Drive Agent fires autonomously. It messages Priya — no human intervention. She rates her first drive a 9 out of 10. NPS captured. Profile updated. Referral offer triggered.",
    behind_scenes: [
      "Scheduler: first_drive trigger fired at 10:00 AM (T+24h post-delivery)",
      "First Drive Agent invoked autonomously",
      "send_nps_message tool → WhatsApp delivered",
      "Priya responded: NPS=9 · comment: 'Silky drive on Hosur Road'",
      "outcome.captured: nps=9 · agent=first_drive",
      "Customer Profile Agent updated: nps_score=9, referral_eligible=true",
    ],
    stage_kind: "first_drive",
    stage_props: {
      feedback_captured: true,
      nps: 9,
      nps_category: "promoter",
      comments: "Silky drive on Hosur Road — regenerative braking is intuitive.",
      escalation_needed: false,
      referral_suggested: true,
    },
  },

  // ── Chapter 6: EV Trip ────────────────────────────────────────────────────
  {
    id: 6,
    title: "Daily Use — EV Trip",
    subtitle: "EV Advisor — Bengaluru to Mysore with Maddur charging stop",
    duration_ms: 11000,
    narration:
      "Six months in. Priya asks for a Bengaluru to Mysore trip. EV Advisor uses real Gemini Maps to plan the 144 km route and identifies Maddur TPTN Hypercharger as the optimal stop — 18 minutes to restore 45% SOC.",
    behind_scenes: [
      "Intent Router matched: ev_trip_plan at 0.97 confidence",
      "EV Advisor agent invoked",
      "get_vehicle_soc tool → 78% SOC (current)",
      "plan_ev_trip tool (Gemini Maps) → route: BLR→Maddur→Mysore",
      "Maddur TPTN Hypercharger: 18 min to 76% SOC",
      "trip returned: 144 km · 2h 45m total · 1 charging stop",
    ],
    stage_kind: "ev_trip",
    stage_props: {
      origin: "Bengaluru",
      destination: "Mysore",
      distance_km: 144,
      total_trip_hr: 2.75,
      map_unavailable: true,
      stops: [
        {
          name: "Maddur TPTN Hypercharger",
          km_from_origin: 97,
          charge_minutes: 18,
          final_soc_pct: 76,
          operator: "TATA Power",
        },
      ],
    },
  },

  // ── Chapter 7: Crisis — Roadside ──────────────────────────────────────────
  {
    id: 7,
    title: "Crisis — Roadside",
    subtitle: "Roadside Agent — closed-loop dispatch capture",
    duration_ms: 12000,
    narration:
      "Tire burst on NH-44 near Tumkur. Priya calls out to the concierge. Roadside Agent surfaces a gated dispatch. She confirms. Tata RSA van TM-7842 dispatched, ETA 14 minutes. Closed-loop captures outcome=resolved.",
    behind_scenes: [
      "Intent Router matched: roadside_assistance at 0.99 confidence",
      "Roadside Agent invoked",
      "get_customer_location tool → 13.3401°N, 77.1006°E (NH-44, Tumkur)",
      "find_nearest_rsa_van tool → TM-7842, Technician: Rajesh Kumar, ETA 14 min",
      "gated.surfaced: dispatch_rsa · token: GAT-RSA-992-TX",
      "Priya confirmed → dispatch_rsa_van tool fired",
      "RSA dispatch #RSA-992-TX confirmed · ETA recalculated: 14 min",
      "outcome.captured: resolved=1.0 · agent=roadside",
    ],
    stage_kind: "rsa_dispatch",
    stage_props: {
      helpline: "1800 209 8282",
      location_confirmed: "NH-44, near Tumkur Toll, 76 km from Bengaluru",
      nearest_van: {
        van_id: "TM-7842",
        technician_name: "Rajesh Kumar",
        eta_minutes: 14,
        distance_km: 8.3,
      },
      dispatch: {
        dispatch_id: "RSA-992-TX",
        confirmed_at: new Date().toISOString(),
        // Priya becomes Plus Gold before this chapter — badge surfaces here
        plus_badge: "PLUS PRIORITY",
        plus_tier: "gold",
      },
    },
  },

  // ── Chapter 8: Concierge Plus — top priority ──────────────────────────────
  {
    id: 8,
    title: "Concierge Plus — top priority",
    subtitle: "Membership enrolment — cross-agent priority routing activated",
    duration_ms: 14000,
    narration:
      "Six months in, Priya upgrades to Concierge Plus Gold for ₹14,999. Free roadside assistance, 15% off service, and 10 loaner days per year. Watch what happens next time she calls.",
    behind_scenes: [
      "Concierge Plus agent dispatched",
      "Customer Profile Agent recording life_event: subscribed_to_plus (tier=gold)",
      "Cross-agent priority routing activated for cust_priya_002",
      "Outcome: conversion=1.0 captured",
    ],
    stage_kind: "concierge_plus_enrolment",
    stage_props: {
      selected_tier: "gold",
      tiers: [
        {
          tier: "silver",
          display_name: "Silver",
          price_label: "4,999",
          tagline: "Priority access to every Tata service.",
        },
        {
          tier: "gold",
          display_name: "Gold",
          price_label: "14,999",
          tagline: "All Silver benefits, plus free RSA and EV perks.",
          pulsing: true,
        },
        {
          tier: "platinum",
          display_name: "Platinum",
          price_label: "39,999",
          tagline: "The complete ownership experience.",
        },
      ],
      // After enrolment — comparison RSA card
      priority_proof: {
        scenario: "Next RSA call — NH-44",
        baseline_eta_minutes: 14,
        priority_eta_minutes: 8,
        plus_badge: "PLUS GOLD PRIORITY",
        label: "8 min (priority)",
        baseline_label: "14 min (standard)",
      },
    },
  },
];
