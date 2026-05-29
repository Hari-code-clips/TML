"use client";

/**
 * /showcase — One-page capability index.
 *
 * Every flagship feature rendered inline with realistic sample data so a
 * jury can see them all at once without hunting through routes. Each
 * section also links to the live surface where the same feature runs on
 * real agent output.
 */

import Link from "next/link";
import { useMemo, useState } from "react";
import { cn } from "@/lib/cn";
import TopBar from "@/components/design-system/TopBar";

import AgentConstellation from "@/components/visual/AgentConstellation";
import DealerHandoff from "@/components/visual/DealerHandoff";
import ModelComparison from "@/components/visual/ModelComparison";
import TcoComparison from "@/components/visual/TcoComparison";
import ChargerList from "@/components/visual/ChargerList";
import ServiceSlots from "@/components/visual/ServiceSlots";
import EmiPanel from "@/components/visual/EmiPanel";
import VisualizerResult from "@/components/visual/VisualizerResult";
import ProvenancePill from "@/components/design-system/ProvenancePill";

// ---------------------------------------------------------------------------
// Sample data — purely for the showcase. None of this hits the backend.
// Mirrors the shapes the real tools emit so the components render identically.
// ---------------------------------------------------------------------------

const CONSTELLATION_EVENTS = [
  "Intent Router fired → matched configure_variant + get_emi + book_test_drive at 0.94 confidence",
  "Sales Agent, Finance Agent, Test Drive Coach dispatched in parallel",
  "get_on_road_price tool dispatched · 87ms",
  "get_emi_quote tool dispatched · Tata Capital · 142ms",
  "find_nearest_dealer tool dispatched · 96ms",
  "Synthesizer merged 3 agent outputs into unified reply in 88ms",
];

const DEALER_HANDOFF_SAMPLE = {
  handoff_id: "HOFF-20260529-A41C03",
  status: "dispatched",
  lead_score: 87,
  lead_tier: "hot",
  score_breakdown: [
    { signal: "baseline", weight: 20 },
    { signal: "tool:get_emi_quote", weight: 15 },
    { signal: "tool:get_insurance_quote", weight: 15 },
    { signal: "tool:get_exchange_valuation", weight: 15 },
    { signal: "tool:book_test_drive", weight: 25 },
    { signal: "intent:book_test_drive", weight: 15 },
    { signal: "engagement_depth", weight: 10 },
  ],
  customer: { name: "Priya Sharma", phone: "+91 99001 12233" },
  favored_model: {
    model_id: "curvv_ev",
    display_name: "Curvv.ev Empowered X 55",
    color: "Empowered Oxide",
  },
  dealer: {
    id: "DLR-BLR-01",
    name: "Tata Motors — Whitefield",
    city: "Bengaluru",
    phone: "+91 80 4500 0003",
    sales_lead: "Priya Menon",
    sla_hours: 4,
  },
  callback_by: new Date(Date.now() + 4 * 60 * 60 * 1000).toISOString(),
  sla_hours: 4,
  notes:
    "Family of 4, Bangalore → Mysore monthly. EMI ₹34,812 over 5y. Trade-in 2020 Maruti Swift valued ₹9.45L.",
  reversible_until: new Date(Date.now() + 10 * 60 * 1000).toISOString(),
};

const MODEL_COMPARISON_SAMPLE = {
  model_ids: ["curvv_ev", "nexon_ev", "harrier_ev"],
  models: [
    { id: "curvv_ev",   display_name: "Curvv.ev",   starting_price_inr: 1699000, powertrain: "EV" },
    { id: "nexon_ev",   display_name: "Nexon.ev",   starting_price_inr: 1249000, powertrain: "EV" },
    { id: "harrier_ev", display_name: "Harrier.ev", starting_price_inr: 2149000, powertrain: "EV" },
  ],
  rows: [
    { attribute: "segment",            values: ["compact_suv", "compact_suv", "midsize_suv"] },
    { attribute: "powertrain",         values: ["EV", "EV", "EV"] },
    { attribute: "starting_price_inr", values: ["1699000", "1249000", "2149000"] },
    { attribute: "claimed_range_km",   values: ["585", "489", "622"] },
    { attribute: "body_style",         values: ["Coupe-SUV", "SUV", "SUV"] },
  ],
};

const TCO_SAMPLE = {
  ev_model: "Curvv.ev",
  ice_alternative: "Curvv (Petrol)",
  years: 5,
  annual_km: 15000,
  ev:  { fuel_inr_per_year: 22500, service_inr_per_year: 8000,  total_inr_per_year: 30500, total_inr: 152500 },
  ice: { fuel_inr_per_year: 92500, service_inr_per_year: 24000, total_inr_per_year: 116500, total_inr: 582500 },
  lifetime_savings_inr: 430000,
};

const CHARGER_LIST_SAMPLE = {
  stations: [
    { id: "STN-12041", name: "Tata Power EZ - MG Road", operator: "Tata Power EZ", distance_km: 0.6,  kw: 50,  available_slots: 3, price_per_kwh_inr: 18, address: "MG Road, Bengaluru" },
    { id: "STN-24811", name: "Phoenix MarketCity Hub",  operator: "Tata Power EZ", distance_km: 2.3,  kw: 150, available_slots: 1, price_per_kwh_inr: 22, address: "Phoenix Mall, Whitefield" },
    { id: "STN-31920", name: "Indiranagar Metro",        operator: "Statiq",         distance_km: 4.1,  kw: 30,  available_slots: 0, price_per_kwh_inr: 16, address: "Indiranagar, Bengaluru" },
    { id: "STN-47013", name: "Manyata Tech Park",        operator: "Tata Power EZ", distance_km: 6.8,  kw: 60,  available_slots: 4, price_per_kwh_inr: 18, address: "Outer Ring Road" },
  ],
};

const SERVICE_SLOTS_SAMPLE = {
  city: "Bengaluru",
  model_id: "curvv_ev",
  slots: [
    { center_id: "SC-BLR-01", center_name: "Tata Motors - Whitefield",   slot_iso: new Date(Date.now() + 24 * 3600 * 1000).toISOString(), duration_min: 90, service_type: "Periodic Maintenance", price_estimate_inr: 2500 },
    { center_id: "SC-BLR-01", center_name: "Tata Motors - Whitefield",   slot_iso: new Date(Date.now() + 48 * 3600 * 1000).toISOString(), duration_min: 90, service_type: "AC Service",           price_estimate_inr: 3500 },
    { center_id: "SC-BLR-02", center_name: "Tata Motors - Koramangala",  slot_iso: new Date(Date.now() + 72 * 3600 * 1000).toISOString(), duration_min: 90, service_type: "Wheel Alignment",     price_estimate_inr: 2000 },
  ],
};

const EMI_SAMPLE = {
  emi_inr: 34812,
  rate_pct: 8.9,
  tenure_years: 5,
  total_payable: 2088720,
  lender: "Tata Capital",
  rate_type: "fixed",
  latency_ms: 142,
  provider: "Gemini 2.5 Pro",
  tool: "get_emi_quote",
};

const IMAGE_SAMPLE = {
  images: [
    { url: "https://s7ap1.scene7.com/is/image/tatamotors/curvv-ev?$BA-1920-925-D$&fmt=avif-alpha",      provenance: "Concept · AI-generated" },
    { url: "https://s7ap1.scene7.com/is/image/tatamotors/oxide?$BA-1920-925-D$&fmt=avif-alpha",         provenance: "Concept · AI-generated" },
    { url: "https://s7ap1.scene7.com/is/image/tatamotors/harrier-ev-nav?$BA-1920-925-D$&fmt=avif-alpha", provenance: "Concept · AI-generated" },
  ],
};

// ---------------------------------------------------------------------------

interface ShowcaseSectionProps {
  id: string;
  title: string;
  blurb: string;
  badge?: string;
  liveHref?: string;
  liveLabel?: string;
  children: React.ReactNode;
}

function ShowcaseSection({
  id,
  title,
  blurb,
  badge,
  liveHref,
  liveLabel = "Open in app",
  children,
}: ShowcaseSectionProps) {
  return (
    <section
      id={id}
      className="border-t border-outline-variant pt-unit-lg pb-unit-lg scroll-mt-24"
      data-testid={`showcase-section-${id}`}
    >
      <div className="flex items-start justify-between gap-unit-md mb-unit-md flex-wrap">
        <div className="flex flex-col gap-1 max-w-2xl">
          <div className="flex items-center gap-2">
            <h2
              className="font-display font-extrabold text-on-surface"
              style={{ fontSize: "clamp(20px, 2.2vw, 26px)" }}
            >
              {title}
            </h2>
            {badge && (
              <span className="font-mono text-[9px] uppercase tracking-widest bg-primary text-on-primary px-1.5 py-[2px] rounded">
                {badge}
              </span>
            )}
          </div>
          <p className="text-on-surface-variant text-body-sm leading-relaxed">
            {blurb}
          </p>
        </div>
        {liveHref && (
          <Link
            href={liveHref}
            className="flex items-center gap-1 font-mono text-[11px] uppercase tracking-widest border border-primary/50 text-primary rounded-full px-unit-md py-unit-xs hover:bg-primary/10 transition-colors flex-shrink-0"
          >
            {liveLabel}
            <span className="material-symbols-outlined text-[14px]" aria-hidden="true">
              arrow_forward
            </span>
          </Link>
        )}
      </div>
      <div className="bg-surface-container-lowest border border-outline-variant rounded-xl p-unit-md">
        {children}
      </div>
    </section>
  );
}

// ---------------------------------------------------------------------------

export default function ShowcasePage() {
  // Reveal constellation events progressively so the panel feels live.
  const [eventIdx, setEventIdx] = useState(CONSTELLATION_EVENTS.length);
  const visibleEvents = useMemo(
    () => CONSTELLATION_EVENTS.slice(0, eventIdx),
    [eventIdx],
  );

  return (
    <div className="min-h-screen bg-background flex flex-col">
      <TopBar />

      <main className="flex-1 max-w-screen-lg mx-auto w-full px-unit-lg py-unit-lg space-y-unit-lg">
        {/* Hero */}
        <header className="space-y-unit-sm">
          <div className="flex items-center gap-unit-sm">
            <span
              className="material-symbols-outlined text-primary text-[28px]"
              aria-hidden="true"
            >
              auto_awesome
            </span>
            <p className="font-mono text-label-mono text-primary uppercase tracking-widest">
              Tata Concierge · Capability Index
            </p>
          </div>
          <h1
            className="font-display font-extrabold text-on-surface"
            style={{ fontSize: "clamp(28px, 4vw, 44px)", lineHeight: 1.05, letterSpacing: "-0.02em" }}
          >
            Every flagship feature, one scroll away.
          </h1>
          <p className="text-on-surface-variant text-body-md max-w-2xl leading-relaxed">
            Each section renders the real component with realistic sample
            data, exactly as it appears in a live agent turn. Use the
            <strong className="text-on-surface"> Showcase launcher</strong>
            {" "}(bottom-left, or press <kbd className="px-1 py-0.5 rounded bg-surface-container border border-outline-variant text-primary text-[11px] font-mono">/</kbd>) to jump from any page in the app.
          </p>
        </header>

        {/* Agent Constellation */}
        <ShowcaseSection
          id="constellation"
          title="Live Agent Constellation"
          badge="NEW"
          blurb="Radial SVG graph of the 9-agent system. The Intent Router (center) fans out to specialists; each active edge lights up as the agent fires, with live tool count and per-call latency. Replaces the static behind-the-scenes log. Intent classification and Synthesizer outcome surface as chips above and below the graph."
          liveHref="/demo"
          liveLabel="Open on /demo"
        >
          <AgentConstellation
            events={visibleEvents}
            active
            provider="Gemini 2.5 Pro"
          />
          <div className="flex items-center gap-unit-sm mt-unit-md">
            <button
              onClick={() => setEventIdx(0)}
              className="font-mono text-[10px] uppercase tracking-widest border border-outline-variant text-on-surface-variant rounded-full px-unit-md py-[3px] hover:border-primary hover:text-primary"
            >
              Reset
            </button>
            <button
              onClick={() => setEventIdx((i) => Math.min(i + 1, CONSTELLATION_EVENTS.length))}
              className="font-mono text-[10px] uppercase tracking-widest border border-primary/50 text-primary rounded-full px-unit-md py-[3px] hover:bg-primary/10"
            >
              Reveal next event
            </button>
            <button
              onClick={() => setEventIdx(CONSTELLATION_EVENTS.length)}
              className="font-mono text-[10px] uppercase tracking-widest border border-primary/50 text-primary rounded-full px-unit-md py-[3px] hover:bg-primary/10"
            >
              Reveal all
            </button>
            <span className="font-mono text-[10px] text-on-surface-variant ml-auto">
              {eventIdx}/{CONSTELLATION_EVENTS.length} events visible
            </span>
          </div>
        </ShowcaseSection>

        {/* Dealer Handoff */}
        <ShowcaseSection
          id="dealer-handoff"
          title="Warm dealer handoff · lead score 87"
          badge="REVENUE"
          blurb="Sales-acceleration loop. Lead score computed transparently from session intents + tools-run weights. GATED tool releases the customer + transcript notes to the nearest dealer for callback within SLA. The breakdown below is the actual contributing signals."
          liveHref="/concierge?model=curvv_ev"
          liveLabel="Try live"
        >
          <DealerHandoff data={DEALER_HANDOFF_SAMPLE} />
        </ShowcaseSection>

        {/* Audit chain badge */}
        <ShowcaseSection
          id="chain-integrity"
          title="Tamper-evident audit chain"
          blurb="SHA-256 prev/next hash chain protects every audit row. The badge above the audit log re-walks the entire chain on demand and reports a verified state — or pinpoints the broken event id when tamper is detected. Lives in the Audit tab of the Supervisor Dashboard."
          liveHref="/admin?admin=true&tab=audit"
          liveLabel="Open admin"
        >
          <div
            className="flex items-center justify-between gap-unit-md rounded-xl px-unit-md py-unit-sm border bg-status-success/5 border-status-success/40"
          >
            <div className="flex items-center gap-unit-sm">
              <span
                className="material-symbols-outlined text-[20px] text-status-success"
                aria-hidden="true"
              >
                verified_user
              </span>
              <div className="flex flex-col">
                <span className="font-mono text-label-mono uppercase tracking-widest text-on-surface">
                  Tamper-Evident Audit Chain
                </span>
                <span className="font-mono text-[11px] text-on-surface-variant">
                  CHAIN VERIFIED · every event hash links cleanly to the prior · sample state
                </span>
              </div>
            </div>
            <span className="flex items-center gap-unit-xs px-unit-md py-unit-sm rounded font-mono text-label-mono tracking-wider uppercase border border-status-success/50 text-status-success">
              <span className="material-symbols-outlined text-[14px]" aria-hidden="true">shield</span>
              VERIFY CHAIN
            </span>
          </div>
        </ShowcaseSection>

        {/* ProvenancePills */}
        <ShowcaseSection
          id="provenance"
          title="Provenance pills"
          blurb="Every numeric / tool-sourced field carries a small chip showing source, tool, latency, and serving model. Hover any pill for the full breakdown."
          liveHref="/demo?chapter=2"
          liveLabel="Live on Chapter 2"
        >
          <div className="flex flex-wrap items-center gap-unit-md">
            <ProvenancePill source="Tata Capital" tool="get_emi_quote"        latencyMs={142} provider="Gemini 2.5 Pro" />
            <ProvenancePill source="Tata AIG"     tool="get_insurance_quote"  latencyMs={98}  provider="Gemini 2.5 Pro" />
            <ProvenancePill source="Orix Auto"    tool="get_exchange_valuation" latencyMs={215} provider="Gemini 2.5 Pro" />
            <ProvenancePill source="Gemini Maps"  tool="plan_ev_trip"          latencyMs={187} provider="Gemini 2.5 Pro" icon="map" />
            <ProvenancePill source="iRA Telemetry" tool="get_nearest_rsa_van"  latencyMs={41}  provider="Gemini 2.5 Pro" icon="my_location" />
          </div>
        </ShowcaseSection>

        {/* Vehicle & color */}
        <ShowcaseSection
          id="color-palette"
          title="Color-accurate vehicle previews"
          blurb="The hero image swaps and the radial backdrop tints with the active swatch hex. Colours with a CDN-verified banner swap the source image; colours without keep the default hero and just paint the backdrop. Auto-cycles every 2.4s."
          liveHref="/concierge?model=harrier_ice"
          liveLabel="Try on Harrier"
        >
          <div className="flex flex-col sm:flex-row gap-unit-md">
            {[
              { label: "Curvv.ev · Empowered Oxide", href: "/concierge?model=curvv_ev",     hex: "#3A4A55" },
              { label: "Harrier · Nitro Crimson",    href: "/concierge?model=harrier_ice",  hex: "#7A1F1F" },
              { label: "Nexon.ev · Empowered Oxide", href: "/concierge?model=nexon_ev",     hex: "#3A4A55" },
            ].map((card) => (
              <Link
                key={card.href}
                href={card.href}
                className="flex-1 rounded-xl border border-outline-variant p-unit-md hover:border-primary/50 transition-colors flex flex-col gap-unit-sm"
              >
                <span
                  className="w-8 h-8 rounded-full border border-outline-variant"
                  style={{ backgroundColor: card.hex }}
                  aria-hidden="true"
                />
                <p className="font-display font-bold text-on-surface text-body-sm">
                  {card.label}
                </p>
                <p className="font-mono text-[10px] text-on-surface-variant uppercase tracking-widest">
                  open · auto-cycles colours
                </p>
              </Link>
            ))}
          </div>
        </ShowcaseSection>

        {/* Model comparison */}
        <ShowcaseSection
          id="model-comparison"
          title="Model comparison"
          blurb="Side-by-side spec sheet for 2–3 models. Previously fell through to a 'coming in a future milestone' placeholder."
        >
          <ModelComparison data={MODEL_COMPARISON_SAMPLE} />
        </ShowcaseSection>

        {/* TCO */}
        <ShowcaseSection
          id="tco-comparison"
          title="TCO · EV vs ICE"
          blurb="Lifetime savings headline + per-side cost bars over N years. Computed by the EV Advisor's get_tco_comparison tool."
        >
          <TcoComparison data={TCO_SAMPLE} />
        </ShowcaseSection>

        {/* Charger list */}
        <ShowcaseSection
          id="charger-list"
          title="Charger list"
          blurb="Tata Power EZ stations near a point: kW, ₹/kWh, available-slots pill, reserve CTA. Previously orphaned."
        >
          <ChargerList data={CHARGER_LIST_SAMPLE} />
        </ShowcaseSection>

        {/* Service slots */}
        <ShowcaseSection
          id="service-slots"
          title="Service slots"
          blurb="Bookable service appointments at certified Tata centres in the next 7 days."
        >
          <ServiceSlots data={SERVICE_SLOTS_SAMPLE} />
        </ShowcaseSection>

        {/* EMI panel with provenance */}
        <ShowcaseSection
          id="finance"
          title="Finance panels with provenance"
          blurb="EMI / Insurance / Exchange panels each carry their own ProvenancePill — hover to see which tool generated the number and how long it took."
          liveHref="/demo?chapter=2"
          liveLabel="See all three"
        >
          <EmiPanel data={EMI_SAMPLE} />
        </ShowcaseSection>

        {/* Generated image */}
        <ShowcaseSection
          id="generated-image"
          title="Generated lifestyle imagery"
          blurb="Gemini 2.5 Flash Image emits a 3-image grid with provenance chips. Previously orphaned visual type."
        >
          <VisualizerResult data={IMAGE_SAMPLE} />
        </ShowcaseSection>

        {/* Voice */}
        <ShowcaseSection
          id="voice"
          title="Sarvam Indian voice · Anushka"
          blurb="Native Indian-English TTS via Sarvam's bulbul:v2. Replies are chunked on sentence boundaries and played back-to-back so multi-paragraph answers never get cut off."
          liveHref="/concierge?model=curvv_ev"
          liveLabel="Send a message"
        >
          <div className="flex items-center gap-unit-md">
            <span
              className="material-symbols-outlined text-primary text-[40px]"
              aria-hidden="true"
            >
              record_voice_over
            </span>
            <div>
              <p className="font-display font-bold text-on-surface text-body-md">
                Speaker · Anushka (en-IN, female)
              </p>
              <p className="font-mono text-[11px] text-on-surface-variant uppercase tracking-widest mt-[2px]">
                Model bulbul:v2 · 22050 Hz · sentence-chunked playback
              </p>
              <p className="text-on-surface-variant text-[12px] mt-unit-xs leading-relaxed">
                Other voices available by editing <code className="text-primary">SARVAM_VOICE</code> in <code>.env</code>: vidya, manisha, arya, abhilash, karun, hitesh.
              </p>
            </div>
          </div>
        </ShowcaseSection>

        <footer className="border-t border-outline-variant pt-unit-md flex items-center justify-between text-on-surface-variant">
          <p className="font-mono text-[11px] uppercase tracking-widest">
            Showcase · {new Date().getFullYear()} · press / to reopen launcher
          </p>
          <Link
            href="/explore"
            className="font-mono text-[11px] uppercase tracking-widest text-primary hover:underline"
          >
            Back to /explore →
          </Link>
        </footer>
      </main>
    </div>
  );
}
