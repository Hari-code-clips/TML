# Tata Motors Sales Concierge — Product Requirements

**Status:** Approved for build
**Build target:** Production application (not a demo)
**Owner:** [TBD]
**Date:** 28 May 2026

This is the **what and why**. For *how*, read `ARCHITECTURE.md`, `AGENTS.md`, `UI.md`, and `BUILD.md`. Claude Code should read all five files before writing a single line.

---

## 1. One-line product

A web application where any Tata Motors prospect or owner converses with a Sales Concierge — by voice or chat — and is served by a fleet of specialist AI agents that handle sales, finance, EV planning, subscription, service, documents, and roadside emergencies, with every action audited and a Supervisor view that watches the whole fleet.

## 2. Why this product, why now

**Tata Motors Passenger Vehicles** (TMPV, post-demerger from TML in October 2025) sells ~70,000 cars a month and runs a customer-care helpline (1800 209 8282) that handles voice traffic across sales enquiries, service questions, EV charging support, finance/insurance queries, document retrieval, and roadside emergencies. Today these are largely human-routed, dealer-mediated, and asynchronous.

The opportunity is to **compress the lead-to-cash cycle and improve owner experience** with a single AI surface that:

- Knows the live Tata lineup (16 models, ICE + EV, prices from ₹5.35L to ₹22L+)
- Recognizes the caller and their vehicle on arrival
- Routes intent in real time across specialist agents that act, not just answer
- Audits every action with reversibility tags so high-stakes operations require explicit confirmation
- Hands off to the right human path when the conversation needs it

Done right, this is the customer surface that proves an agentic architecture can move real revenue.

## 3. Scope of this build

### In scope

**A single Sales Concierge web application** with:

- **9 agents**, all routed through one Concierge front-door pattern (Intent → Parallel sub-agents → Synthesis)
- **Voice and chat** in the same conversation
- **Visual surface** that streams imagery, maps, EMI tables, and product cards alongside the conversation
- **A 360° spinner** for exterior product views, using Tata's existing Scene7 image sequences
- **A generative visualizer** ("See your family in the Tata") using Gemini 2.5 Flash Image
- **Real Tata catalog data** seeded from the live site (`cars.tatamotors.com`, `ev.tatamotors.com`)
- **Real partner branding** (Tata Capital, Tata AIG, Orix, Tata Power EZ) with mocked APIs behind clean interfaces — real integrations land as follow-up work
- **A Supervisor dashboard** for admin monitoring of the fleet
- **Full audit log** of every routing decision, tool call, gated confirmation, and outcome

### Out of scope for this build (explicit)

- No autonomous agents yet — Lead Nurture, Service Predictive, Subsidy Claim, and Inventory Aging are documented as extension points but not built
- No closed-loop *outcome learning* — we ship the conversation loop only; the outcome store and policy-tuning loop are deferred
- No real partner-API integrations — Tata Capital, Tata AIG, Orix, dealer DMS are mocked
- No true 3D viewer (three.js + GLB) — the 360° spinner is the visualizer
- No WhatsApp, email, SMS, or PSTN voice — web-only
- No Hindi or regional languages — English-only voice and chat
- No payment processing — gated actions surface intent and pass the customer to Tata's existing Click-to-Drive checkout

## 4. The 9 agents

| # | Name | Layer | One-line job |
|---|---|---|---|
| 1 | **Concierge** | Orchestrator | Reads intent, fans out to sub-agents in parallel, synthesizes one reply |
| 2 | **Sales** | Sub-agent | Recommend, configure, price, book test drive, reserve vehicle |
| 3 | **Finance** | Sub-agent | EMI quote (Tata Capital), insurance (Tata AIG), exchange/trade-in |
| 4 | **EV Advisor** | Sub-agent | Range, charging, trip planning, TCO vs ICE |
| 5 | **Subscription** | Sub-agent | Orix monthly subscription quotes, contract drafting |
| 6 | **Service** | Sub-agent | Status, slot booking, invoice explanation |
| 7 | **Documents** | Sub-agent | RC, insurance, warranty, owner manual retrieval |
| 8 | **Roadside** | Sub-agent | RSA dispatch — gated, every dispatch requires confirmation |
| 9 | **System Supervisor** | Meta | Watches fleet, surfaces anomalies, admin dashboard |

Full specifications in `AGENTS.md`.

## 5. Provider strategy

| Component | Provider |
|---|---|
| Agent brain (primary) | **Gemini 2.5 Pro** via Gemini Enterprise key |
| Agent brain (fallback) | **OpenAI GPT-5** when Gemini is rate-limited or down |
| Voice transcription (dev) | Browser SpeechRecognition |
| Voice transcription (prod upgrade path) | **OpenAI Whisper** |
| Speech synthesis | Browser SpeechSynthesis (dev), Gemini TTS or ElevenLabs (prod upgrade path) |
| Image generation | **Gemini 2.5 Flash Image** (Nano Banana) |
| Maps | **Gemini Maps Platform** — static maps, route polylines, dealer/charger pins |
| Orchestration framework | **LangGraph** (Python) |

Detailed routing and fallback logic in `ARCHITECTURE.md`.

## 6. Stack at a glance

| Layer | Choice |
|---|---|
| Frontend | Next.js 15 App Router + TypeScript |
| Styling | Tailwind CSS with the Stitch design tokens |
| Icons | Material Symbols Outlined |
| Client state | Zustand |
| Server state | TanStack Query |
| Backend | Python 3.12 + FastAPI (async) |
| Orchestration | LangGraph with Postgres-backed checkpointing |
| Database | Postgres + SQLAlchemy 2.0 (async) |
| Migrations | Alembic |
| Event bus (in-process) | Postgres LISTEN/NOTIFY |
| Auth | [PLACEHOLDER — pending user decision] |
| FastAPI hosting | [PLACEHOLDER — pending user decision] |
| Next.js hosting | Vercel |

## 7. Users and their goals

**Prospect (Priya Sharma persona).** Browsing for a car. Goal: find the right model, see it visually, get a credible price + EMI, book a test drive. Uses the Concierge with voice or chat. Doesn't have a vehicle on file yet.

**Owner (Arjun Sharma persona).** Owns a Tata Nexon EV. Goal: get service updates, retrieve documents, plan a long-distance EV trip, get help if something goes wrong. Recognized on arrival; agents have context.

**Internal operator (Admin persona).** Monitors the fleet. Goal: see live agent activity, investigate anomalies, audit specific conversations, export compliance logs.

## 8. The 10 UI surfaces (Stitch designs locked)

All 10 screens are designed in the Stitch "Editorial Concierge" system. Both Stitch batches are checked into the repo. Color palette is pinned (see `UI.md`).

| Route | Screen | Drives |
|---|---|---|
| `/` | Landing | New session entry |
| `/concierge` | Active conversation (Priya buying flow) | Sales sub-agent — model card + EMI panel |
| `/visualize` | "See your family in the Tata" generative result | Generative visualizer |
| `/service` | Service status, technician callback, invoice | Service sub-agent |
| `/documents` | Document gallery (RC, insurance, warranty, manual) | Documents sub-agent |
| `/roadside` | Emergency dispatch with map and helpline | Roadside sub-agent (gated) |
| `/subscription` | Orix monthly subscription quote | Subscription sub-agent |
| `/ev-trip` | Trip planning with charging stops on map | EV Advisor sub-agent |
| `/finance` | EMI + Insurance + Exchange three-column quote | Finance sub-agent |
| `/admin` | Supervisor dashboard with audit log | System Supervisor |

## 9. Success criteria for this build

The PRD is delivered. Claude Code reads the five files and produces a running application that:

1. Starts cleanly with `make dev` (or equivalent) — frontend, backend, and Postgres come up together
2. Lands on the Sales Concierge with the locked design system
3. Routes a single voice/chat conversation through Concierge → Sales → Synthesizer with visible streaming
4. Renders the Sales sub-agent's output as a model card + EMI panel exactly matching the Stitch S2 screen
5. Handles a multi-intent query ("Curvv EV for 18 lakhs, Bangalore commute, Mysore trip") by parallel-dispatching Sales + Finance + EV Advisor and synthesizing one coherent reply
6. Generates a "See your family in the Tata" image via Gemini 2.5 Flash Image
7. Dispatches a mock roadside RSA with explicit gated confirmation and renders the Stitch S5 (roadside) screen
8. Writes every routing decision and tool call to the audit log, viewable on `/admin`
9. Falls back from Gemini to GPT-5 cleanly when a configured kill-switch is flipped

If those 9 things work, this build is done. Anything beyond is the next phase.

## 10. Out-of-band reminders for Claude Code

These are the things the previous PRD got wrong and Claude Code needs to internalize:

- **Build vertically, not horizontally.** Get one full path (Sales) working end-to-end before scaffolding the others. `BUILD.md` is sequenced this way.
- **Don't improvise the design system.** The Stitch tokens, fonts, components, and patterns are authoritative. Reference HTML files are checked in. Lift them.
- **Mock partner APIs behind clean interfaces.** The Finance sub-agent calls `get_emi_quote(...)`; whether that hits a mock or Tata Capital is invisible to the agent. The mocks must return data shaped like the real APIs will.
- **The catalog is data, not strings in prompts.** Models, prices, image URLs, click-to-drive deeplinks all come from `data/catalog_seed.json`. Agents read from the catalog via tools.
- **Latency is a feature.** Voice conversations die at >1.2s perceived turn latency. Stream where possible; parallelize where possible; cache where possible.
- **Reversibility tags are enforced in code, not prompts.** The tool registry tags every tool `read_only` / `reversible` / `gated`. A `gated` tool cannot fire without an explicit confirmation payload, full stop.

---

**Next steps:** Read `ARCHITECTURE.md` for the spine, then `AGENTS.md` for the fleet, then `UI.md` for the surface, then `BUILD.md` for the sequence.
