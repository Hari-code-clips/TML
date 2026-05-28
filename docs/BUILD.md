# Build Plan

This is the **sequence** Claude Code follows. Each milestone is small, vertical (touches frontend + backend + data), and ends with a runnable verification command. **Do not start milestone N+1 until milestone N's verification passes.**

Read after `PRD.md`, `ARCHITECTURE.md`, `AGENTS.md`, and `UI.md`.

---

## Operating principles for Claude Code

1. **Vertical slices, not horizontal sweeps.** Get one sub-agent fully working (Sales) before scaffolding the others. The previous PRD failed because Claude Code was asked to scaffold everything at once and produced stubs everywhere.
2. **Verify after every milestone.** Every milestone has a `make verify:mN` command. If it fails, stop and fix. Don't proceed to N+1 with a broken N.
3. **Lift, don't redesign.** The Stitch reference HTML files in `stitch/` are authoritative for layout, spacing, and component shape. Convert them to React; don't reinvent them.
4. **Mock external APIs from day one.** Tata Capital, Tata AIG, Orix, Tata Power EZ, dealer DMS, iRA telemetry — all return realistic shaped data from `backend/app/adapters/`. The real integrations are a follow-up project.
5. **Streaming is non-negotiable.** Every agent turn streams via SSE. Don't batch up a full reply.
6. **Audit log is non-negotiable.** Every state transition and tool call writes to `audit_events`. A turn with no audit entries is a bug.
7. **Read all four other docs first.** PRD → ARCHITECTURE → AGENTS → UI → then come back here.

---

## Pre-flight: repository scaffold

Before milestone 1, set up the empty repository structure exactly as documented in `ARCHITECTURE.md` §14. Use the canonical names and layout. Create empty `__init__.py` files where Python expects them. Add a top-level `Makefile`, `docker-compose.yml`, `.env.example`, and `README.md`.

```bash
# Verification — these must all exist and be empty-or-stub
make verify:scaffold
```

The Makefile must have these targets at minimum:
- `make install` — install backend deps (uv pip install -e .) and frontend deps (pnpm install)
- `make dev` — start Postgres (docker), backend, frontend concurrently
- `make test` — run pytest + vitest
- `make verify:m1` through `make verify:m12` — milestone checks
- `make seed` — load catalog + demo customers into Postgres

`.env.example` declares every environment variable the system reads:

```
GEMINI_API_KEY=
GEMINI_MAPS_API_KEY=
OPENAI_API_KEY=
DATABASE_URL=postgresql://tata:tata@localhost:5432/tata_concierge
LANGGRAPH_CHECKPOINT_PG_URL=${DATABASE_URL}
PROVIDER_PRIMARY=gemini-2.5-pro
PROVIDER_FALLBACK=gpt-5
PROVIDER_FALLBACK_KILLSWITCH=false
GEMINI_IMAGE_MODEL=gemini-2.5-flash-image
LOG_LEVEL=INFO
AUTH_PROVIDER=placeholder  # to be replaced
FRONTEND_URL=http://localhost:3000
```

---

## Milestone 1 — The Spine

**Goal.** Postgres up, all tables created, catalog seeded, audit log writable, FastAPI alive, Next.js alive. No agents yet.

**Tasks.**

1. **docker-compose.yml** — Postgres 16 service.
2. **Backend skeleton:**
   - `backend/pyproject.toml` with deps: `fastapi`, `uvicorn[standard]`, `sqlalchemy[asyncio]`, `asyncpg`, `alembic`, `pydantic`, `pydantic-settings`, `python-multipart`, `langgraph`, `langgraph-checkpoint-postgres`, `google-genai`, `openai`.
   - `backend/app/config.py` reads env vars via pydantic-settings.
   - `backend/app/db/models.py` declares SQLAlchemy models for the schema in `ARCHITECTURE.md` §7.
   - `backend/app/db/session.py` creates async engine + sessionmaker.
   - Alembic migration `001_initial_schema.py` creating all tables.
   - `backend/app/main.py` FastAPI app with `/api/health` and `/api/health/providers` routes.
3. **Audit logger:**
   - `backend/app/audit/logger.py` exports `audit.log(event_type, **payload)` — writes to `audit_events` async with a fire-and-forget pattern (background task).
4. **Seed script:**
   - `data/seed.py` loads `data/catalog_seed.json` into `models`, `customers`, `vehicles` tables.
5. **Frontend skeleton:**
   - `frontend/` Next.js 15 + TypeScript scaffold.
   - `frontend/tailwind.config.ts` with the canonical tokens from `UI.md` §2.
   - Root layout pulls in Manrope, Plus Jakarta Sans, Geist Mono, Material Symbols Outlined from Google Fonts.
   - `frontend/app/page.tsx` renders a placeholder "Tata Motors · Sales Concierge — Spine Ready" with the TopBar component (brand stripe + page title).
   - `frontend/components/design-system/TopBar.tsx`, `BrandStripe.tsx`, `EntityBadge.tsx`, `ProvenancePill.tsx` exist as the first brand primitives.
6. **Stitch reference checked in** at `stitch/batch_1/` and `stitch/batch_2/` — copy the unzipped folders.

**Verification (`make verify:m1`):**

```bash
# Backend
curl -f http://localhost:8000/api/health | jq '.status == "ok"'
curl -f http://localhost:8000/api/health/providers | jq '.gemini and .openai'

# Database
psql $DATABASE_URL -c "SELECT count(*) FROM models;" | grep -E "^\s*16"      # 16 models seeded
psql $DATABASE_URL -c "SELECT count(*) FROM customers;" | grep -E "^\s*3"     # 3 demo customers seeded

# Audit log writable
curl -X POST http://localhost:8000/api/_smoke/audit  # endpoint inserts a test row
psql $DATABASE_URL -c "SELECT count(*) FROM audit_events WHERE event_type='_smoke';" | grep -E "^\s*1"

# Frontend
curl -f http://localhost:3000 | grep "Spine Ready"
```

**Definition of done.** Run `make dev`. Visit `http://localhost:3000`. See the Tata TopBar with the red brand stripe and "Spine Ready" message. Visit `http://localhost:8000/api/health/providers` and see Gemini + OpenAI both reachable.

---

## Milestone 2 — The Tool Registry

**Goal.** A working tool registry with reversibility enforcement. No LLM yet. Tools are callable directly via test scripts and return realistic shaped data from adapters.

**Tasks.**

1. **`backend/app/tools/registry.py`** — `Tool`, `ReversibilityTag` enum, `execute_tool(...)` with the enforcement logic from `ARCHITECTURE.md` §4.
2. **Mock adapters** — minimal versions of:
   - `adapters/tata_capital.py` → `get_emi_quote()` returns plausible numbers based on inputs (rate ~8.85%, computes EMI via standard formula)
   - `adapters/tata_aig.py` → `get_insurance_quote()` returns IDV (90% of on-road) and premium (~2.5% of IDV/year)
   - `adapters/orix.py` → `get_subscription_quote()` returns monthly fee scaled by tenure
   - `adapters/tata_power_ez.py` → `get_charging_stations()` returns 5-10 stations within radius
   - `adapters/dealer_dms.py` → `get_service_slots()`, `get_service_status()` return realistic statuses
   - `adapters/ira_telemetry.py` → `get_battery_health()` returns SOH 88-95%, cycle count, thermal state
3. **Sales tools** registered: `get_models`, `get_variant`, `compare_models`, `get_on_road_price`, `get_360_images`, `book_test_drive`, `reserve_vehicle`.
4. **Gated token table:** issuing and verifying tokens for gated actions per `ARCHITECTURE.md` §4.1.
5. **Test:** `backend/tests/test_tool_registry.py` covers:
   - Read-only tool runs immediately.
   - Reversible tool runs and registers an undo entry.
   - Gated tool without token returns `GATED_PENDING`; with valid token, executes.
   - Gated tool with invalid/expired token raises.
   - Every call writes one `tool.invoke` and one `tool.result` (or `tool.error`) audit event.

**Verification (`make verify:m2`):**

```bash
pytest backend/tests/test_tool_registry.py -v
# All tests pass.

# Manual sanity:
python -m backend.scripts.tool_smoke
# Should print: get_models() → 16 rows; get_on_road_price("curvv_ev", "Empowered X 55", "Bangalore") → ~22,40,000
```

**Definition of done.** All registry tests green. Gated enforcement works. Audit log has entries for every tool call.

---

## Milestone 3 — The Concierge graph with a single sub-agent (Sales)

**Goal.** End-to-end Concierge → Sales → Synthesizer working in the backend. No streaming yet, no frontend integration. Just: POST a turn, get back a synthesized reply.

**Tasks.**

1. **Provider clients:**
   - `backend/app/providers/gemini.py` — `call_gemini(messages, tools, schema)` using `google-genai` SDK.
   - `backend/app/providers/openai_fallback.py` — `call_openai(messages, tools, schema)` mapping schemas.
   - `backend/app/providers/__init__.py` — `call_llm(...)` with fallback logic per `ARCHITECTURE.md` §5.2.
2. **LangGraph graph:**
   - `backend/app/graphs/state.py` — `ConciergeState` TypedDict.
   - `backend/app/graphs/concierge.py` — the 3-node graph (intent_router → dispatch → synthesizer).
   - Postgres checkpointer wired via `langgraph-checkpoint-postgres`.
3. **Intent Router:**
   - `backend/app/agents/intent_router.py` — calls Gemini with the schema from `AGENTS.md` §1.1 and the routing table from `ARCHITECTURE.md` §2.2.
   - System prompt in `backend/app/agents/prompts/intent_router.md`.
4. **Sales sub-agent:**
   - `backend/app/agents/sales/agent.py` subclass of the base `SubAgent`.
   - `backend/app/agents/sales/prompt.md` — full system prompt per `AGENTS.md` §2.
   - `backend/app/agents/sales/output_schema.py` — `SalesStructured` pydantic model.
5. **Synthesizer:**
   - `backend/app/agents/synthesizer.py` — composes final message + visual payload.
   - System prompt in `backend/app/agents/prompts/synthesizer.md`.
6. **Sub-agent dispatch:**
   - `backend/app/graphs/dispatch.py` — `run_parallel_dispatch` with `asyncio.gather` and timeout policy from `ARCHITECTURE.md` §2.3.
7. **Turn API (non-streaming for now):**
   - `POST /api/sessions` creates a session.
   - `POST /api/sessions/{id}/turns` accepts `{"text": "..."}`, runs the graph, returns the full result as JSON.

**Verification (`make verify:m3`):**

```bash
# Create a session
SESSION=$(curl -s -X POST http://localhost:8000/api/sessions -H "Content-Type: application/json" -d '{}' | jq -r .id)

# Send a sales-only turn
curl -s -X POST http://localhost:8000/api/sessions/$SESSION/turns \
  -H "Content-Type: application/json" \
  -d '{"text": "Show me the Nexon EV"}' | jq .

# Expectation:
# - response.final_message contains "Nexon" and a price
# - response.visual_payload.type == "model_card"
# - response.visual_payload.data.model_id == "nexon_ev"
# - audit_events for this turn includes: intent.extracted, subagent.invoke (sales),
#   tool.invoke × N, subagent.complete (sales), turn.complete
```

**Definition of done.** One non-streaming Sales turn works end-to-end. Audit log shows the full trace. Fallback works (set `PROVIDER_FALLBACK_KILLSWITCH=true`, retry the same turn, see audit log entry `provider.fallback` and result still returned).

---

## Milestone 4 — Streaming + the /concierge UI

**Goal.** The Sales conversation is live in the browser at `/concierge`, matching Stitch S2 batch 1.

**Tasks.**

1. **Streaming turn endpoint:**
   - Replace `POST /api/sessions/{id}/turns` JSON response with SSE per `ARCHITECTURE.md` §8.1.
   - Emit `intent.extracted`, `subagent.started`, `subagent.complete`, `token.delta`, `visual.payload`, `turn.complete` events.
2. **Frontend `/concierge` route:**
   - Lift the Stitch S2 batch 1 HTML directly into `frontend/app/concierge/page.tsx` as JSX.
   - Replace static data with props from the streaming state.
3. **Visual components:**
   - `<ModelCard />` — renders the left panel from the visual payload (`type: model_card`).
   - `<VariantPicker />`, `<ColorSwatchRow />` — interactive controls below the model card. On variant change, send a `configure_variant` turn.
   - `<EmiPanelMini />` — the right-panel on-road price block from S2.
4. **Transcript:**
   - `<TranscriptBubble />`, `<TypingIndicator />` per `UI.md` §3.2.
   - `useTurnStream(sessionId)` hook handles the SSE per `UI.md` §5.
5. **Voice input (browser API):**
   - `<VoiceButton />` wired to `window.SpeechRecognition`. On final transcript, sends a turn.
6. **Speech output:**
   - On `turn.complete`, the concierge bubble's text is synthesized via `SpeechSynthesisUtterance` with `lang: 'en-IN'`.

**Verification (`make verify:m4`):**

```bash
# Manual visual check
open http://localhost:3000
# 1. Click "How can we help" → /concierge loads with Stitch S2 layout
# 2. Type "Show me the Curvv EV in white"
# 3. Watch tokens stream into the concierge bubble
# 4. Watch the left panel swap to the Curvv EV model card with white selected
# 5. Click microphone, say "What's the EMI on a 7-year loan with 20% down?"
#    (Finance not built yet → Synthesizer politely says it's not available — this is OK)
# 6. Click Variant: "Empowered X 55" → new turn fires, panel updates

# Automated playwright check
pnpm test:e2e:m4
```

**Definition of done.** The Stitch S2 screen is live. Sales conversations work end-to-end with streaming. Voice input + voice output work in Chrome.

---

## Milestone 5 — Finance + EV Advisor sub-agents (parallel dispatch)

**Goal.** The multi-intent test case from `AGENTS.md` §1 works: *"Curvv EV around 18 lakhs, Bangalore commute, monthly Mysore trip"* fans out to Sales + Finance + EV Advisor in parallel and synthesizes one coherent reply.

**Tasks.**

1. **Finance sub-agent:**
   - `backend/app/agents/finance/` — agent, prompt, output schema per `AGENTS.md` §3.
   - Finance tools: `get_emi_quote`, `get_insurance_quote`, `get_exchange_valuation`, `apply_for_loan`, `get_insurance_binder`.
2. **EV Advisor sub-agent:**
   - `backend/app/agents/ev_advisor/` per `AGENTS.md` §4.
   - EV tools: `get_charging_stations`, `plan_ev_trip`, `get_battery_health`, `get_tco_comparison`, `reserve_charger`.
   - `plan_ev_trip` uses the seeded Tata Power EZ adapter and computes mandatory stops based on battery and distance.
3. **Routing table:** update `intent_router.py` to route the new intents.
4. **Frontend visual components:**
   - `<EmiPanel />`, `<InsurancePanel />`, `<ExchangePanel />` for `/finance` (Stitch S6 batch 2).
   - `<TripMap />`, `<TripPlanCard />` for `/ev-trip` (Stitch S5 batch 2).
5. **Multi-payload rendering:** when multiple sub-agents return visual payloads, the Concierge UI shows a tabbed layout in the left panel. Tabs = `{Sales, Finance, EV Advisor}`. Default tab is the primary intent's agent.

**Verification (`make verify:m5`):**

```bash
SESSION=$(curl -s -X POST http://localhost:8000/api/sessions -d '{}' -H "Content-Type: application/json" | jq -r .id)

# The multi-intent test case
curl -N -X POST http://localhost:8000/api/sessions/$SESSION/turns \
  -H "Content-Type: application/json" \
  -d '{"text": "I am looking at a Curvv EV for around 18 lakhs. I commute 40km a day in Bangalore and travel to Mysore once a month. What are my options?"}' \
  | grep -E "subagent.started.*sales" \
  | grep -E "subagent.started.*finance" \
  | grep -E "subagent.started.*ev_advisor"
# All three sub-agents started in the same turn

# Check the synthesis covers all three domains
curl http://localhost:8000/api/sessions/$SESSION | jq '.turns[-1].text' \
  | grep -E "(Curvv|18|EMI|monthly|Mysore|charging|stop)"
# At least 4 of these tokens should appear in one coherent reply

# Latency budget
curl http://localhost:8000/api/sessions/$SESSION | jq '.turns[-1].latency_ms'
# total < 5000ms, dispatch (parallel) < 3500ms
```

**Definition of done.** The flagship multi-intent example works. Three sub-agents run in parallel; Synthesizer composes one reply; latency budget holds.

---

## Milestone 6 — Visualizer ("See your family in the Tata")

**Goal.** A user can ask "Show me my family in a Tata Harrier on a weekend getaway" and get 3 generated images back, matching Stitch S3 batch 1.

**Tasks.**

1. **Visual generation tool:**
   - `backend/app/tools/shared_tools.py` → `generate_visual(model_id, scene_hint, family_hint?)`.
   - Locked prompt template in `backend/app/providers/gemini_image.py` that always includes "Tata [model] interior", scene context, and the model's interior reference image URL from Scene7.
   - Returns 3 variants, all watermarked with metadata; provenance pill data in the response.
2. **Safety filter:**
   - `backend/app/providers/gemini_image.py` → `validate_prompt(prompt) -> bool`. Rejects prompts mentioning non-Tata vehicles, real Tata employees, inappropriate scenes, or third-party brand vehicles.
3. **Async job pattern:**
   - `POST /api/visualize/generate` returns a `job_id` immediately; the Gemini Image call runs in a background task.
   - `GET /api/visualize/{job_id}` polls until results are ready.
   - SSE event `visual.payload` with `type: "generated_image"` fires when complete.
4. **Frontend `/visualize`:**
   - Lift the Stitch S3 batch 1 layout. Three-card grid with `<ProvenancePill />` overlay on each.
   - Action buttons: Regenerate, Try different scene, Save, Share, Email.
   - "Save" persists the job result to `bookings` with `type: visualization`.

**Verification (`make verify:m6`):**

```bash
# E2E
SESSION=$(curl -s -X POST http://localhost:8000/api/sessions -d '{}' -H "Content-Type: application/json" | jq -r .id)
curl -X POST http://localhost:8000/api/sessions/$SESSION/turns \
  -d '{"text": "Show me what my family would look like inside the new Tata Harrier on a weekend getaway"}' \
  -H "Content-Type: application/json"

# Wait for the job (max 30s)
JOB_ID=$(curl http://localhost:8000/api/sessions/$SESSION | jq -r '.turns[-1].visual_payload.data.job_id')
for i in $(seq 1 30); do
  STATUS=$(curl http://localhost:8000/api/visualize/$JOB_ID | jq -r .status)
  [ "$STATUS" = "complete" ] && break
  sleep 1
done

# Should have 3 image URLs
curl http://localhost:8000/api/visualize/$JOB_ID | jq '.results | length' | grep -E "^\s*3"

# Safety filter test — should reject
curl -X POST http://localhost:8000/api/visualize/generate \
  -H "Content-Type: application/json" \
  -d '{"prompt": "Show a Tata Harrier alongside a Mahindra XUV700"}' \
  | jq '.rejected == true'
```

**Definition of done.** Image generation works. Safety filter blocks invalid prompts. Stitch S3 batch 1 page renders the results.

---

## Milestone 7 — Subscription, Service, Documents sub-agents

**Goal.** Three more sub-agents online, each with its dedicated Stitch screen.

**Tasks.**

1. **Subscription sub-agent + tools** per `AGENTS.md` §5. Stitch S4 batch 2 page at `/subscription`.
2. **Service sub-agent + tools** per `AGENTS.md` §6. Stitch S1 batch 2 page at `/service`.
3. **Documents sub-agent + tools** per `AGENTS.md` §7. Stitch S2 batch 2 page at `/documents`.
4. **Identity gating:** Service and Documents require an authenticated customer (via the placeholder auth). The Concierge surfaces an "Identify yourself with phone OTP" gated action when an anonymous prospect asks for these.
5. **Visual components:** `<SubscriptionQuote />`, `<ServiceStatus />`, `<DocumentGallery />`.

**Verification (`make verify:m7`):**

```bash
# As demo customer Arjun (owner), check service status
SESSION=$(curl -s -X POST http://localhost:8000/api/sessions -d '{"customer_id": "cust_arjun_001"}' -H "Content-Type: application/json" | jq -r .id)
curl -X POST http://localhost:8000/api/sessions/$SESSION/turns \
  -d '{"text": "What is the status of my Nexon EV?"}' \
  -H "Content-Type: application/json" | jq '.visual_payload.type == "service_status"'

# As anonymous prospect, try to fetch documents
SESSION2=$(curl -s -X POST http://localhost:8000/api/sessions -d '{}' -H "Content-Type: application/json" | jq -r .id)
curl -X POST http://localhost:8000/api/sessions/$SESSION2/turns \
  -d '{"text": "Show me my RC document"}' \
  -H "Content-Type: application/json" | jq '.pending_confirmations[0].type == "phone_otp"'

# Subscription quote
SESSION3=$(curl -s -X POST http://localhost:8000/api/sessions -d '{}' -H "Content-Type: application/json" | jq -r .id)
curl -X POST http://localhost:8000/api/sessions/$SESSION3/turns \
  -d '{"text": "What would a Tata Nexon subscription cost me in Bangalore for 24 months?"}' \
  -H "Content-Type: application/json" | jq '.visual_payload.type == "subscription_quote"'
```

**Definition of done.** Six sub-agents online. Three new pages match their Stitch designs. Identity gating works.

---

## Milestone 8 — Roadside (the gated-emergency case)

**Goal.** Roadside Assistance works end-to-end with explicit gated confirmation, matching Stitch S3 batch 2.

This milestone is its own because Roadside has the strictest gating and the highest stakes. Get it right.

**Tasks.**

1. **Roadside sub-agent + tools** per `AGENTS.md` §8.
2. **Gated flow:**
   - User says "my tire burst."
   - Roadside sub-agent extracts location, surfaces a `gated.surfaced` event with the dispatch parameters.
   - Frontend shows `<GatedActionPrompt />` overlay with two CTAs: "Dispatch now" (primary, tertiary tone) and "Call helpline instead" (outlined).
   - User confirms → `POST /api/sessions/{id}/confirm` → dispatch fires → Stitch S3 batch 2 screen renders.
3. **Helpline button:** the helpline button is a `tel:18002098282` link, always visible during a Roadside conversation, regardless of confirmation state.
4. **Frontend `/roadside`** lifts Stitch S3 batch 2 exactly. Calm visual treatment, tertiary stripe in TopBar, sticky bottom call buttons.

**Verification (`make verify:m8`):**

```bash
SESSION=$(curl -s -X POST http://localhost:8000/api/sessions -d '{"customer_id": "cust_arjun_001"}' -H "Content-Type: application/json" | jq -r .id)

# Step 1: report emergency
curl -X POST http://localhost:8000/api/sessions/$SESSION/turns \
  -d '{"text": "My front tire just burst on NH-44 near Sangareddy"}' \
  -H "Content-Type: application/json" > emergency_response.json

# Should surface a gated action
TOKEN=$(jq -r '.pending_confirmations[0].token' emergency_response.json)
[ -n "$TOKEN" ] && echo "Gated token issued: $TOKEN"

# Step 2: try to call dispatch_rsa WITHOUT confirmation — must fail
curl -X POST http://localhost:8000/api/_smoke/force_dispatch_no_token \
  -d '{"vin": "MAT846034SWF15326"}' \
  -H "Content-Type: application/json" | jq '.error == "GATED_REQUIRED"'

# Step 3: confirm the gated action
curl -X POST http://localhost:8000/api/sessions/$SESSION/confirm \
  -d "{\"token\": \"$TOKEN\"}" \
  -H "Content-Type: application/json" | jq '.dispatched == true'

# Audit log shows: gated.surfaced, gated.confirmed, tool.invoke (dispatch_rsa)
psql $DATABASE_URL -c "SELECT event_type FROM audit_events WHERE session_id='$SESSION' ORDER BY id;" \
  | grep -E "(gated.surfaced|gated.confirmed|tool.invoke)"
```

**Definition of done.** Roadside emergency flow works. Gated enforcement is provable: skipping the confirmation step is impossible from the API. Frontend matches Stitch S3 batch 2.

---

## Milestone 9 — Supervisor + /admin dashboard

**Goal.** The System Supervisor is running. The `/admin` page shows live agent activity, anomalies for review, and an audit log search.

**Tasks.**

1. **Supervisor watcher:**
   - `backend/app/supervisor/watcher.py` — background task running every 60s, computing the metrics in `AGENTS.md` §9.1.
   - Writes findings to a new `anomalies` table.
2. **Admin endpoints:**
   - `GET /api/admin/audit` — paginated audit log with filters (session_id, agent, event_type, time range).
   - `GET /api/admin/live` — SSE stream of audit events as they land.
   - `GET /api/admin/anomalies` — current anomalies.
   - `POST /api/admin/anomalies/{id}/dismiss` — mark dismissed.
3. **Frontend `/admin`:**
   - Lift Stitch S7 batch 2.
   - 4 KPI tiles at top (live counters).
   - Live Activity feed (SSE).
   - Anomalies queue.
   - Audit log table with search + Export Logs button (downloads JSONL).
4. **Auth gate:** `/admin` requires a placeholder admin role. Until real auth lands, use a query param `?admin=true` and a check in middleware.

**Verification (`make verify:m9`):**

```bash
# Generate some traffic
for i in $(seq 1 5); do
  SESSION=$(curl -s -X POST http://localhost:8000/api/sessions -d '{}' -H "Content-Type: application/json" | jq -r .id)
  curl -s -X POST http://localhost:8000/api/sessions/$SESSION/turns -d '{"text":"Show me the Nexon EV"}' -H "Content-Type: application/json" > /dev/null
done

# Admin endpoints
curl http://localhost:8000/api/admin/audit?limit=10 | jq '.events | length' | grep -E "^\s*10"
curl http://localhost:8000/api/admin/anomalies | jq 'type == "array"'

# Force an anomaly by failing a tool 6 times
for i in $(seq 1 6); do
  curl -X POST http://localhost:8000/api/_smoke/force_tool_error -d '{"tool":"get_charging_stations"}' -H "Content-Type: application/json"
done

# Wait for supervisor cycle (max 90s)
for i in $(seq 1 90); do
  COUNT=$(curl -s http://localhost:8000/api/admin/anomalies | jq '[.[] | select(.metric=="tool_error_rate")] | length')
  [ "$COUNT" -ge 1 ] && break
  sleep 1
done

# Frontend
open http://localhost:3000/admin?admin=true
# Visual check: KPIs, live feed, anomalies, audit table
```

**Definition of done.** Supervisor surfaces anomalies. `/admin` matches Stitch S7 batch 2. Operator can dismiss anomalies and export the audit log.

---

## Milestone 10 — Polish, provider fallback hardening, latency budget

**Goal.** The app feels production-quality. Provider fallback works reliably. p95 latency holds at <2.5s per turn.

**Tasks.**

1. **Provider fallback:** end-to-end test that simulates Gemini 429 and shows the conversation completes via GPT-5 with `provider.fallback` audit event.
2. **Caching:**
   - `get_models()`, `get_variant()`, `get_on_road_price()` results cached in-process for 5 minutes.
   - Visualizer results cached by prompt hash for 1 hour.
3. **Latency instrumentation:**
   - Each turn's `latency_ms` field reports per-stage timings.
   - Surfaced on `/admin` as a p50/p95 chart.
4. **Error states in UI:**
   - Sub-agent timeout → that sub-agent's panel shows "Information unavailable. Try again?" instead of blank.
   - Provider fallback → small notice "Operating in backup mode" in TopBar.
   - Network failure → toast with retry.
5. **Loading states for every visual payload type:** skeleton states match the final component dimensions to prevent layout shift.
6. **Mobile QA:** all 10 routes work below 600px.
7. **Accessibility audit:** axe-core run with zero serious violations.

**Verification (`make verify:m10`):**

```bash
# Force fallback
export PROVIDER_FALLBACK_KILLSWITCH=true
make restart-backend

# Same multi-intent test — should still work via GPT-5
SESSION=$(curl -s -X POST http://localhost:8000/api/sessions -d '{}' -H "Content-Type: application/json" | jq -r .id)
curl -X POST http://localhost:8000/api/sessions/$SESSION/turns \
  -d '{"text":"Curvv EV for 18 lakhs Bangalore Mysore monthly"}' \
  -H "Content-Type: application/json" | jq '.provider_used == "gpt-5"'

# Latency
ab -n 20 -c 4 -p turn.json -T application/json \
  http://localhost:8000/api/sessions/$SESSION/turns
# p95 < 2500ms

# Accessibility
pnpm test:a11y

# Reset
export PROVIDER_FALLBACK_KILLSWITCH=false
```

**Definition of done.** Provider fallback works. p95 latency holds. No serious accessibility violations.

---

## Milestone 11 — Documentation & runbook

**Goal.** Anyone who comes after the build can understand, run, and operate the system.

**Tasks.**

1. **`README.md`** at repo root: 5-minute getting-started, architecture diagram, link to each PRD doc.
2. **`docs/RUNBOOK.md`:**
   - How to recover from Postgres being down.
   - How to flip the provider fallback kill-switch (and when to).
   - How to investigate a routing accuracy anomaly.
   - How to handle a customer complaint about an RSA dispatch.
   - On-call playbook for production.
3. **`docs/SCRAPER_FOLLOWUP.md`:** documented spec for the Playwright scraper that will replace `data/catalog_seed.json`. Specifies the URL patterns to crawl, the JSON shape to produce, and the rotation policy (nightly).
4. **`docs/AUTH_FOLLOWUP.md`:** documented spec for swapping the placeholder auth for the chosen provider (when the user decides).
5. **`docs/AUTONOMOUS_AGENTS.md`:** the deferred Lead Nurture / Service Predictive / Subsidy Claim / Inventory Aging agents — design notes for when they're built.

**Verification (`make verify:m11`):**

```bash
# README has the right links
grep -E "(PRD.md|ARCHITECTURE.md|AGENTS.md|UI.md|BUILD.md)" README.md | wc -l | grep -E "^\s*5"

# Runbook covers the 4 required scenarios
grep -E "^##" docs/RUNBOOK.md | wc -l | grep -E "^\s*[5-9]"

# Scraper spec is real, not a TODO
[ $(wc -l < docs/SCRAPER_FOLLOWUP.md) -gt 50 ] && echo "OK"
```

**Definition of done.** A new engineer can read README + RUNBOOK and ship a hotfix.

---

## Milestone 12 — Demo recording + handoff

**Goal.** A 5-minute recorded walkthrough showing every screen and every flow, suitable for showing Tata stakeholders.

**Tasks.**

1. Seed a fresh database via `make seed`.
2. Record screen + audio walking through:
   - Landing → Concierge → "Curvv EV around 18 lakhs Bangalore commute Mysore monthly trip" → see Sales/Finance/EV Advisor parallel response with tabs
   - Switch to Visualize → "family in Tata Harrier on a weekend getaway" → 3 generated images
   - Switch to Subscription → "Nexon subscription in Bangalore for 24 months" → quote screen
   - As Arjun Sharma → "what is my Nexon EV service status" → service status screen
   - As Arjun Sharma → "my tire burst on NH-44" → gated confirmation → roadside dispatch
   - Switch to /admin → live activity, anomalies, audit log, export
3. Save recording to `docs/demo.mp4`.

**Verification (`make verify:m12`):**

```bash
[ -f docs/demo.mp4 ] && [ $(stat -c%s docs/demo.mp4) -gt 5000000 ]  # >5MB recording exists
```

**Definition of done.** Hand-off package complete.

---

## What "done" means for this entire build

When all 12 milestones pass `make verify`, the application:

- Runs on `make dev` against a fresh Postgres
- Serves the 10 Stitch screens at their routes
- Routes any reasonable customer message through the 9 agents correctly
- Handles parallel multi-intent queries with one synthesized reply
- Generates visualizer images with provenance
- Dispatches roadside RSA only after explicit gated confirmation
- Writes a complete audit trail
- Falls over from Gemini to GPT-5 cleanly
- Shows the Supervisor everything

That's the production application. From here, the next phase is real partner API integration, the autonomous agent fleet, and the outcome/learning loop.

---

## What Claude Code should never do

- Add a tool without registering it with a reversibility tag
- Make an LLM call outside `providers/gemini.py` or `providers/openai_fallback.py`
- Make an HTTP call outside `adapters/`
- Skip the audit log
- Write a sub-agent without a system prompt file at `agents/{name}/prompt.md`
- Change the Stitch design tokens
- Add a 4th node to the Concierge graph
- Build horizontally — finish each milestone fully before moving on
- "Improve" the design system mid-build

If you find yourself wanting to do any of these, stop and re-read the PRD docs. The answer is in there.
