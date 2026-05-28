# Tata Motors Sales Concierge — Full Agentic Orchestration Design

**Status:** Approved for build · **Date:** 2026-05-28 · **Owner:** Build team

This document is the canonical design for the production Tata Motors Sales Concierge with closed-loop agentic orchestration, official Tata brand integration, and lifecycle-tabbed UI.

It supersedes the original scope (Milestones 1–4) which shipped a vertical slice. Everything here builds on that foundation; nothing is rebuilt from scratch.

---

## 1. Vision

A single AI surface that serves a Tata Motors customer through their entire lifecycle — from "I want a car" through "my friend just bought one because of me" — using a fleet of 22 specialist agents coordinated by one Concierge, with every interaction feeding a closed learning loop, on official Tata Motors brand.

The closed loop is what makes it agentic rather than reactive. Agents don't just answer questions — they observe, decide, and act, and every action's outcome flows back to tune the fleet.

---

## 2. The customer lifecycle (the spine)

Eight stages. Every agent and every screen maps to one or more of these.

| # | Stage | Customer state | Key needs |
|---|---|---|---|
| 1 | **Awareness** | "I want a car" | Recommendations, comparisons, family-fit |
| 2 | **Research** | Comparing models, configuring | EMI math, on-road price, insurance |
| 3 | **Decision** | "Curvv or Harrier?" | Test drive, visualizer, exchange valuation |
| 4 | **Purchase** | Pays deposit | Paperwork, finance approval, delivery date |
| 5 | **Onboarding** | Just took delivery | App pairing, charger install, first-drive |
| 6 | **Daily use** | Driving every day | Range/charging, navigation, fuel savings |
| 7 | **Service** | Something needs attention | Booking, status, invoice explanation |
| 8 | **Crisis** | Tire burst / accident / theft | Roadside, accident help, lockout |
| 9 | **Lifecycle** | 3+ years in | Warranty, AMC, upgrade, resale |
| 10 | **Loyalty** | Happy customer | Referrals, second car, evangelism |

(Counted 10 above because Crisis and Lifecycle/Loyalty are distinct enough to deserve their own agents.)

---

## 3. The agent fleet (22 agents + 2 meta)

### 3.1 Concierge layer (1)

**Concierge** — Intent router + parallel dispatcher + synthesizer. Three-node LangGraph. **Already built.** No changes.

### 3.2 Sub-agents (22)

| # | Agent | Lifecycle stage | Built? | Tata partner stack |
|---|---|---|---|---|
| 1 | **Sales** | Awareness → Decision | ✅ M3 | — (catalog only) |
| 2 | **Finance** | Research → Purchase | M5 | Tata Capital + Tata AIG |
| 3 | **EV Advisor** | Research, Daily use | M5 | Tata Power EZ Charge |
| 4 | **Subscription** | Awareness / alternate | M7 | Orix |
| 5 | **Service** | Service | M7 | Authorized dealer DMS |
| 6 | **Documents** | Onboarding → Lifecycle | M7 | RC, insurance, warranty, manual |
| 7 | **Roadside** | Crisis | ✅ M8 design | Tata RSA 1800 209 8282 |
| 8 | **Lifestyle Match** | Awareness (NEW) | Phase B | catalog + Gemini Pro |
| 9 | **Visualizer** | Decision (PRD M6) | Phase D | Gemini 2.5 Flash Image |
| 10 | **Test Drive Coach** | Decision (NEW) | Phase D | Dealer DMS + Maps |
| 11 | **Exchange Valuator** | Decision (NEW) | Phase D | Tata used-car desk + Gemini Vision |
| 12 | **Lead Nurture** (autonomous) | Awareness → Purchase | Phase C | WhatsApp Business / Email |
| 13 | **Document Agent** | Purchase (NEW) | Phase D | KYC + RTO + Tata Capital |
| 14 | **Delivery Tracker** | Purchase → Onboarding (NEW) | Phase D | Dealer DMS |
| 15 | **First Drive Agent** | Onboarding (NEW) | Phase D | iRA + NPS capture |
| 16 | **App Pairing Agent** | Onboarding (NEW) | Phase D | iRA Connected app |
| 17 | **Home Charger Agent** | Onboarding EV (NEW) | Phase D | Tata Power EZ |
| 18 | **Service Predictive** (autonomous) | Service (PRD deferred) | Phase C | iRA telemetry |
| 19 | **Recall Watch** | Service (NEW) | Phase D | Tata Motors recall registry |
| 20 | **Accident Helper** | Crisis (NEW) | Phase D | Tata AIG FNOL + tow + police |
| 21 | **Warranty Watch** | Lifecycle (NEW) | Phase D | Tata AMC desk |
| 22 | **Upgrade Concierge** | Lifecycle (NEW) | Phase D | Exchange + Sales |
| 23 | **Loyalty Tier Manager** | Loyalty (NEW) | Phase D | Tata Neu loyalty integration (mocked) |
| 24 | **Referral Concierge** | Loyalty (NEW) | Phase D | Internal referral ledger |
| 25 | **Family Lifecycle Agent** | Loyalty (NEW) | Phase D | Profile + life events |
| 26 | **Carbon Coach** (EV only) | Daily use, Loyalty (NEW) | Phase D | iRA + electricity grid data |

That's **26 sub-agents** (the spec calls them "22+" — the count grew slightly when Document Agent and First-Drive Agent were split for separation of concerns).

### 3.3 Meta agents (2)

| # | Agent | Role |
|---|---|---|
| **M1** | **System Supervisor** | Watches the fleet, surfaces anomalies (PRD §M9). |
| **M2** | **Customer Profile Agent** | The brain of the closed loop. Listens to events from all agents, maintains the unified customer record. |

### 3.4 Agent shape (every agent follows this)

```
backend/app/agents/<agent_name>/
├── prompt.md             # system prompt (markdown)
├── agent.py              # SubAgent subclass
├── output_schema.py      # pydantic output model
├── tools.py              # tool registrations (with reversibility tags)
└── tests/                # unit tests
```

---

## 4. Closed-loop orchestration

This is the architectural piece that makes the build "agentic" rather than "chatbot with tools."

### 4.1 The loop in four stages

```
┌────────────────────────────────────────────────────────────────────┐
│                         CUSTOMER PROFILE                            │
│  Single record per customer (keyed by phone).                       │
│  Holds: identity, vehicles, lifecycle stage, life events,          │
│  preferences, conversation memory, outcomes, loyalty tier.         │
└──────────────────▲─────────────────────────────────────────┬────────┘
                   │ READ                                    │ WRITE
                   │                                         ▼
              ┌────┴───────────────────────────────────────────┐
              │   22 sub-agents (Sales, Finance, EV, ...)      │
              │   read profile to act, write events back       │
              └────┬───────────────────────────────────────────┘
                   │
                   ▼
        ┌──────────────────┐         ┌────────────────────┐
        │   EVENT BUS      │────────►│   OUTCOME STORE    │
        │ Postgres LISTEN/ │         │ One row per agent  │
        │ NOTIFY           │         │ action with a      │
        └──────────────────┘         │ measurable outcome │
                   │                  └──────────┬─────────┘
                   ▼                             │
        ┌──────────────────┐                     ▼
        │   SUPERVISOR     │            ┌───────────────────┐
        │ anomaly +        │            │   POLICY TUNER    │
        │ KPI watcher      │            │ Weekly batch job. │
        └────────┬─────────┘            │ Adjusts intent→   │
                 │                       │ agent routing     │
                 ▼                       │ weights and       │
        ┌──────────────────┐            │ proactive trigger │
        │   /admin UI      │            │ thresholds.       │
        │ KPIs, live feed, │            └────────┬──────────┘
        │ anomalies,       │                     │
        │ outcome rollups  │                     ▼
        └──────────────────┘            ┌───────────────────┐
                                         │ PROACTIVE         │
                                         │ TRIGGERS          │
                                         │ • Lead Nurture    │
                                         │ • Service Predict │
                                         │ • Warranty Watch  │
                                         │ • Upgrade         │
                                         └───────────────────┘
```

### 4.2 The four loop ingredients

1. **Customer Profile** — `customer_profiles` table. New for this phase.
   ```sql
   CREATE TABLE customer_profiles (
       customer_id          TEXT PRIMARY KEY REFERENCES customers(id),
       lifecycle_stage      TEXT NOT NULL,           -- prospect|buyer|owner|loyalist
       lifestyle            JSONB,                    -- commute_km, family_size, parking, hobbies
       financial_profile    JSONB,                    -- income_band, credit_pref, exchange_car
       life_events          JSONB,                    -- {type, date, details}[]
       loyalty_tier         TEXT,                     -- bronze|silver|gold|platinum
       referrals_made       INTEGER DEFAULT 0,
       referral_code        TEXT UNIQUE,
       preferred_channel    TEXT,                     -- web|whatsapp|voice|email
       last_active_at       TIMESTAMPTZ,
       memory               JSONB,                    -- cross-session memory excerpts
       updated_at           TIMESTAMPTZ DEFAULT NOW()
   );
   ```

2. **Outcome Store** — `outcomes` table. New.
   ```sql
   CREATE TABLE outcomes (
       id                   BIGSERIAL PRIMARY KEY,
       customer_id          TEXT REFERENCES customers(id),
       session_id           UUID,
       agent                TEXT NOT NULL,            -- which sub-agent
       intent               TEXT NOT NULL,            -- e.g. get_emi
       action               TEXT NOT NULL,            -- e.g. quoted_emi
       outcome_type         TEXT NOT NULL,            -- conversion|nps|satisfaction|resolved
       outcome_value        NUMERIC,                  -- conversion 0/1, NPS 0..10, etc.
       captured_at          TIMESTAMPTZ DEFAULT NOW(),
       meta                 JSONB
   );
   ```

3. **Event Bus** — Postgres `LISTEN/NOTIFY` on channel `agent_events`. Every agent emits structured events; the Supervisor and Policy Tuner subscribe.

4. **Policy Tuner** — `app/supervisor/policy_tuner.py`. Cron-style job (runs hourly initially; weekly when stable). Reads outcomes, adjusts `INTENT_TO_AGENTS` routing weights, can toggle proactive triggers, can A/B test prompt variants.

### 4.3 Proactive triggers (autonomous agents)

Three agents run **without a user message**:
- **Lead Nurture** — cron `*/30 * * * *`. Scans for abandoned configurations >24h old; if customer has a contact channel, drafts a follow-up message and surfaces it as a "gated send" (sales manager approves before WA fires).
- **Service Predictive** — cron `0 3 * * *` (3am daily). Scans all VINs' iRA telemetry; if any vehicle's predicted-failure score crosses threshold, creates a service booking proposal and notifies the customer.
- **Warranty Watch** — cron `0 4 * * 1` (Monday 4am). Scans warranties expiring in 60 days; surfaces AMC renewal offers to the Sales team.

All three write to the audit log just like reactive agents.

---

## 5. Brand integration (cars.tatamotors.com / ev.tatamotors.com)

### 5.1 Wordmark

- **Primary site (ICE + general)**: lift `https://s7ap1.scene7.com/is/image/tatamotors/logo-new-black?$HL-50-33-D$` into `<TopBar>` instead of the text "TATA MOTORS".
- **EV context**: lift `https://s7ap1.scene7.com/is/image/tatapassenger/tata-ev-logo-70x40-black` when the customer is exploring an EV model or on a route with `?theme=ev`.

### 5.2 Two-theme system

| Token | ICE / general theme | EV theme |
|---|---|---|
| `bg-background` | `#f8f9ff` (Magnolia) | `#0a0a0a` (true black) |
| `text-on-background` | `#0c1c30` | `#f4f4f6` |
| `bg-surface-container-lowest` | `#ffffff` | `#161618` |
| `border-outline-variant` | `#c1c7d3` | `#2a2a2e` |
| `primary` | `#004f8e` (Tata Denim) | `#3ea6ff` (lighter blue for contrast on dark) |
| `tertiary` | `#a00020` (Tata Red) | `#ff5d6c` (lighter red for contrast on dark) |

Implementation: a `data-theme="ev"` attribute on `<html>` driven by route or model context, switched by a `useTheme()` hook in Next.js. Tailwind uses `[data-theme="ev"]` selectors to override the M3 tokens.

### 5.3 Editorial tagline strip

Each ModelCard pulls its `tagline` from the catalog (e.g., "Drive Better Tomorrow" for Nexon.ev, "We are Warriors, We are Harriers" for Harrier) and displays it editorial-style above the hero image, in Manrope 800.

### 5.4 Sustainability badges (EV pages)

EV routes show two non-removable badges:
- "Lifetime HV Battery Warranty"
- "26,000+ charging stations" (Tata Power EZ + partners as of 2026)

Sourced from `ev.tatamotors.com` live content.

### 5.5 Hero imagery

All ModelCards use the verified Scene7 keys from `data/catalog_scraped.json` (47 validated HTTP 200 URLs across 16 models). PLACEHOLDER_IMAGE fallback for 404s — but with the new scraped data, fallbacks should be rare.

---

## 6. UI restructure — lifecycle tabs

Replace the current single `/concierge` page with a tabbed navigation that maps directly to lifecycle stages. Each tab is a tailored surface for the agents serving that stage.

```
┌──────────────────────────────────────────────────────────────────────────────┐
│  TATA   | Sales Concierge                  [PROSPECT badge]   [user/login]  │
│  [logo] |                                                                    │
├──────────────────────────────────────────────────────────────────────────────┤
│  [Explore] [Configure & Quote] [Test Drive] [My Vehicle] [Service] [Admin]  │  ← Tabs
└──────────────────────────────────────────────────────────────────────────────┘
```

### 6.1 The six tabs

| Tab | Route | Lifecycle stages | Primary agents | Components |
|---|---|---|---|---|
| **Explore** | `/explore` | Awareness, Research | Lifestyle Match, Sales, Visualizer, EV Advisor, Comparison | ModelCard, ComparisonGrid, LifestyleQuiz |
| **Configure & Quote** | `/quote` | Research, Decision | Finance (EMI/insurance), Subscription (Orix), Exchange Valuator | EmiPanel, InsurancePanel, ExchangePanel, SubscriptionQuote |
| **Test Drive** | `/test-drive` | Decision | Test Drive Coach, Sales (book), Visualizer | DealerMap, SlotPicker, RouteRecommendation |
| **My Vehicle** | `/my-vehicle` | Onboarding, Daily, Lifecycle, Loyalty | Documents, EV Advisor (trip), First Drive, App Pairing, Home Charger, Warranty Watch, Upgrade Concierge, Carbon Coach, Family Lifecycle, Loyalty Tier Manager, Referral Concierge | VehicleStatus, DocumentGallery, EVTripPlanner, CO2Tracker, LoyaltyCard, ReferralLink |
| **Service** | `/service` | Service, Crisis | Service, Service Predictive, Recall Watch, Loaner Coordinator, Accident Helper, Roadside | ServiceStatus, RecallNotice, RsaDispatch, AccidentFNOL |
| **Admin** | `/admin` | (internal) | Supervisor, Policy Tuner | KPI tiles, LiveActivityFeed, AnomalyQueue, OutcomeChart, AuditTable |

### 6.2 The persistent Concierge

The conversation surface stays available across all tabs as a **persistent right-rail drawer** (collapsed by default). Click to expand → full chat + voice. The chat sends context-aware turns based on which tab the user is on (e.g., on `/quote`, "show me cheaper" routes to Finance, not Sales).

### 6.3 Tab navigation behavior

- Anonymous prospect lands on `/explore`. Other tabs visible but locked behind phone OTP.
- After OTP, Owner tabs (`/my-vehicle`, `/service`) unlock based on whether a vehicle is on file.
- Admin tab gated by admin role (placeholder for now).
- The tabs reflect the customer's current lifecycle stage with a subtle highlight on the most relevant tab.

---

## 7. Data model additions

Beyond the existing 8 tables (Customer, Vehicle, ModelCatalog, Session, Turn, AuditEvent, Booking, GatedToken):

```sql
-- Phase A
CREATE TABLE customer_profiles (...);  -- see §4.2

-- Phase C
CREATE TABLE outcomes (...);           -- see §4.2
CREATE TABLE proactive_triggers (
    id              UUID PK,
    agent           TEXT NOT NULL,
    customer_id     TEXT REFERENCES customers(id),
    trigger_reason  TEXT NOT NULL,
    proposed_action JSONB NOT NULL,
    status          TEXT NOT NULL,     -- proposed|approved|sent|cancelled
    created_at      TIMESTAMPTZ DEFAULT NOW(),
    actioned_at     TIMESTAMPTZ
);
CREATE TABLE routing_weights (
    id              UUID PK,
    intent          TEXT NOT NULL,
    agent           TEXT NOT NULL,
    weight          NUMERIC NOT NULL DEFAULT 1.0,
    updated_by      TEXT,               -- 'policy_tuner' | 'manual'
    updated_at      TIMESTAMPTZ DEFAULT NOW()
);

-- Phase D
CREATE TABLE referrals (
    id              UUID PK,
    referrer_id     TEXT REFERENCES customers(id),
    referred_phone  TEXT,
    referred_id     TEXT REFERENCES customers(id),  -- populated when they convert
    status          TEXT NOT NULL,     -- pending|registered|test_drove|purchased|expired
    reward_value_inr INT,
    created_at      TIMESTAMPTZ DEFAULT NOW()
);
CREATE TABLE loyalty_events (
    id              BIGSERIAL PK,
    customer_id     TEXT REFERENCES customers(id),
    event_type      TEXT NOT NULL,     -- purchase|amc_renew|referral|nps_promoter
    points_delta    INT NOT NULL,
    created_at      TIMESTAMPTZ DEFAULT NOW()
);
CREATE TABLE recalls (
    id              UUID PK,
    model_id        TEXT REFERENCES model_catalog(id),
    vin_range       TEXT,
    issue           TEXT NOT NULL,
    severity        TEXT NOT NULL,     -- critical|safety|service
    announced_on    DATE,
    fix_window_days INTEGER
);
```

LangGraph checkpointer tables: created automatically by `langgraph-checkpoint-postgres` (already wired).

---

## 8. Provider stack (Tata-only)

| Capability | Provider | Adapter |
|---|---|---|
| LLM (primary) | Gemini 2.5 Pro | `app/providers/gemini.py` ✅ |
| LLM (fallback) | OpenAI GPT-5 | `app/providers/openai_fallback.py` ✅ |
| Image gen | Gemini 2.5 Flash Image | `app/providers/gemini_image.py` (Phase D) |
| Maps | Gemini Maps Platform | `app/providers/gemini_maps.py` (Phase A) |
| Vision (exchange valuation) | Gemini 2.5 Pro multimodal | re-use gemini.py |
| Voice transcription | Browser SpeechRecognition (dev) → Whisper (prod) | `lib/voice.ts` ✅ |
| Voice synthesis | Browser SpeechSynthesis (dev) → ElevenLabs (prod) | `lib/voice.ts` ✅ |
| Finance | **Tata Capital** | `app/adapters/tata_capital.py` ✅ |
| Insurance | **Tata AIG** | `app/adapters/tata_aig.py` ✅ |
| Subscription | **Orix** | `app/adapters/orix.py` ✅ |
| Charging | **Tata Power EZ** | `app/adapters/tata_power_ez.py` ✅ |
| Service centers | **Authorized Tata dealer DMS** | `app/adapters/dealer_dms.py` ✅ |
| Telemetry | **iRA** (Tata's connected platform) | `app/adapters/ira_telemetry.py` (folded into tata_power_ez) |
| Roadside | **Tata RSA 1800 209 8282** | `app/adapters/dealer_dms.py` (extend in Phase D) |
| Loyalty | **Tata Neu** (mocked for now) | `app/adapters/tata_neu.py` (Phase D) |
| Messaging | WhatsApp Business API (Tata's existing) | `app/adapters/whatsapp.py` (Phase D mock; live integration follow-up) |
| Auth | Tata ID SSO + phone OTP | placeholder (real wiring is follow-up) |
| Payments | Tata Pay / Razorpay | placeholder (live wiring is follow-up) |

**No non-Tata partners.** No Stripe, no Google login, no AWS SES, no Twilio. Everything funnels through the Tata partner stack.

---

## 9. Phase plan (executable)

### Phase A — Foundation (Task #12)
**Duration:** ~2–3 days of focused build.
- Lift official wordmark, implement two-theme system
- Wire Gemini Maps Platform (static maps, directions, geocoding)
- Re-seed DB with scraped catalog (138 variants, 86 colors, 47 image URLs)
- Add `customer_profiles` table + migration
- Phase A passes when: real Maps render on `/ev-trip`, EV routes flip to dark theme, ModelCard shows all scraped variants/colors.

### Phase B — Lifecycle expansion (Task #13)
**Duration:** ~4–5 days.
- Build Finance, EV Advisor, Subscription, Service, Documents, Roadside sub-agents (PRD M5/M7/M8)
- Build Lifestyle Match Agent (new)
- Build the 4 corresponding screens: `/finance` (renamed `/quote`), `/ev-trip` (folded into `/my-vehicle`), `/service`, `/subscription` (folded into `/quote`)
- Each sub-agent has prompt.md + output_schema + tools + tests
- Phase B passes when: the AGENTS.md §1 flagship multi-intent example works end-to-end across Sales + Finance + EV Advisor in parallel.

### Phase C — Closed loop (Task #14)
**Duration:** ~3–4 days.
- Add `outcomes` + `proactive_triggers` + `routing_weights` tables
- Outcome capture wired into every agent's `invoke()`
- Lead Nurture + Service Predictive + Warranty Watch as cron-scheduled autonomous agents
- Supervisor watcher + `/admin` page
- Policy Tuner as weekly batch
- Customer Profile Agent (the brain — listens to events, maintains the unified record)
- Phase C passes when: a fake telemetry event triggers Service Predictive autonomously, which surfaces a proposed booking, which a sales manager approves on `/admin`, and the outcome is captured in `outcomes`.

### Phase D — Remaining agents (Task #15)
**Duration:** ~5–7 days.
- Build the 13 net-new agents (Visualizer, Test Drive Coach, Exchange Valuator, Document Agent, Delivery Tracker, First Drive, App Pairing, Home Charger, Recall Watch, Accident Helper, Loaner Coordinator, Upgrade Concierge, Loyalty Tier, Referral, Family Lifecycle, Carbon Coach)
- Each follows the standard sub-agent shape
- Closed-loop integration: each writes outcomes + reads profile
- Phase D passes when: every lifecycle stage has at least one agent acting on it.

### Phase E — UI restructure (Task #16)
**Duration:** ~3–4 days.
- Implement the 6-tab navigation
- EV dark theme
- Official wordmark + editorial tagline strip
- Persistent Concierge drawer
- Playwright integration tests covering the full closed-loop journey
- Phase E passes when: a clean install of the app on a fresh machine lands on `/explore`, the user goes through Explore → Quote → Test Drive → My Vehicle → Service, and the experience feels like an official Tata digital surface.

---

## 10. Out of scope (explicit)

- **Real partner integrations.** Tata Capital, Tata AIG, Orix, Tata Power EZ, dealer DMS, iRA all stay mocked behind clean adapter interfaces. The shapes match the live APIs so swapping in real keys is a follow-up project.
- **Hindi or regional language voice.** Whisper supports it; we don't ship voice in Hindi this round.
- **Mobile native apps.** Web only. The iRA Connected app integration is a launch link, not a native build.
- **Real payments.** Reservation deposits surface intent and link to Tata's Click-to-Drive checkout.
- **In-vehicle display integration.** Future. We're cloud + web only.
- **CRM sync.** Salesforce / Tata's internal CRM sync is a follow-up.
- **Multi-tenant.** Single Tata Motors instance.

---

## 11. Success criteria

When this design is fully built, a customer can:

1. Land on `/explore` as an anonymous prospect, answer 5 lifestyle questions, get a personalized top-3 recommendation
2. Configure a variant, get an EMI from Tata Capital, an insurance quote from Tata AIG, an exchange valuation, **all in one chat turn** with parallel dispatch
3. Book a test drive, receive a confirmation with a dealer route on a Gemini Maps thumbnail
4. Reserve the vehicle (gated confirmation, no payment but click-through to Tata Click-to-Drive)
5. Receive a "first drive" call 24 hours after delivery
6. On their Nexon.ev, plan a Bangalore → Mysore trip with charging stops on a real Gemini Maps polyline
7. Get a notification when a recall affects their VIN
8. Burst a tire on NH-44; the Roadside agent dispatches with gated confirmation; the van location streams live on a map
9. 3 years later, get a proactive AMC renewal nudge from Warranty Watch
10. Refer a friend; both get rewarded; outcomes captured in the loop

And the System Supervisor on `/admin` shows the entire fleet's KPIs, anomalies, and outcomes in real time.

---

## 12. Reviewer notes

- **Brand authenticity:** wordmark lifted from Scene7 (not redrawn); colors match the live Tata sites; editorial taglines from the catalog.
- **Reversibility tags enforced in code, not prompts:** still true. Every gated action goes through the registry. No bypass.
- **Provider lock-in:** all agent LLM calls go through `providers/__init__.py`. No agent makes raw API calls.
- **Audit log non-optional:** every state transition writes an event. Outcomes write to a SEPARATE table so policy-tuning doesn't pollute the immutable audit log.
- **Profile is single source of truth:** every agent reads + writes the Customer Profile. No siloed memory.

End of design.
