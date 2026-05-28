# Architecture

This document is the *spine*. Read after `PRD.md`. Everything in `AGENTS.md`, `UI.md`, and `BUILD.md` assumes the contracts defined here.

---

## 1. The mental model

A web client (Next.js) opens a session and exchanges messages with a backend (FastAPI). The backend hands each turn to a **LangGraph** state graph whose nodes are agents and tools. The Concierge node decides intent and dispatches to one or more sub-agent nodes in parallel; their outputs are synthesized into a single response that streams back to the client.

```
┌──────────────┐      WebSocket/SSE      ┌──────────────┐
│  Next.js 15  │ ◄─────────────────────► │   FastAPI    │
│  React 19    │                         │   (async)    │
│  Zustand     │                         └──────┬───────┘
│  Tailwind    │                                │
└──────────────┘                                ▼
                                          ┌──────────────┐
                                          │  LangGraph   │
                                          │  state graph │
                                          └──────┬───────┘
                                                 │
                            ┌────────────────────┼────────────────────┐
                            ▼                    ▼                    ▼
                     ┌──────────────┐    ┌──────────────┐    ┌──────────────┐
                     │ Gemini 2.5   │    │  Tool        │    │  Postgres    │
                     │ Pro (primary)│    │  Registry    │    │  (state +    │
                     │ GPT-5 (fail) │    │  + adapters  │    │   audit)     │
                     └──────────────┘    └──────────────┘    └──────────────┘
```

---

## 2. The LangGraph graph

The Concierge is a graph with three named nodes plus a router edge:

```python
# Simplified — full implementation in examples/concierge_graph.py

from langgraph.graph import StateGraph, END

graph = StateGraph(ConciergeState)

graph.add_node("intent_router", run_intent_router)
graph.add_node("dispatch", run_parallel_dispatch)
graph.add_node("synthesizer", run_synthesizer)

graph.set_entry_point("intent_router")
graph.add_edge("intent_router", "dispatch")
graph.add_edge("dispatch", "synthesizer")
graph.add_edge("synthesizer", END)

graph = graph.compile(checkpointer=postgres_checkpointer)
```

### 2.1 State schema

```python
class ConciergeState(TypedDict):
    # Inputs
    session_id: str
    customer_id: str | None       # null = anonymous prospect
    turn_id: str
    user_message: str
    user_message_audio: bytes | None
    locale: str                   # "en-IN"

    # Intent stage
    extracted_intents: list[Intent]   # see §2.2
    extracted_entities: dict          # {"model": "...", "city": "...", "budget_inr": ...}

    # Dispatch stage
    active_sub_agents: list[str]      # ["sales", "finance", "ev_advisor"]
    sub_agent_outputs: dict[str, SubAgentOutput]
    tool_calls: list[ToolCall]        # accumulated for audit

    # Synthesis stage
    final_message: str
    visual_payload: VisualPayload | None   # what the client should render
    pending_confirmations: list[GatedAction]  # gated actions awaiting customer "yes"

    # Meta
    provider_used: str                # "gemini-2.5-pro" or "gpt-5"
    latency_ms: dict[str, int]        # per-stage timings
```

### 2.2 Intent and entity extraction

The Intent Router emits a structured object via Gemini function calling:

```python
class Intent(BaseModel):
    name: Literal[
        "browse_models", "compare_models", "configure_variant",
        "get_price", "get_emi", "get_insurance", "exchange_car",
        "ev_range_check", "ev_trip_plan", "find_charger",
        "book_test_drive", "reserve_vehicle",
        "subscription_quote", "draft_subscription",
        "service_status", "book_service", "explain_invoice",
        "fetch_document", "download_document",
        "roadside_emergency", "rsa_dispatch",
        "smalltalk", "out_of_scope"
    ]
    confidence: float                 # 0..1
    primary: bool                     # is this the dominant intent?

class IntentExtraction(BaseModel):
    intents: list[Intent]
    entities: dict
    requires_authentication: bool     # true if intents need a known customer
```

**Routing table** — maps intent names to sub-agents (one intent may route to multiple sub-agents):

| Intent | Sub-agents triggered |
|---|---|
| `browse_models`, `compare_models`, `configure_variant`, `get_price` | Sales |
| `get_emi`, `get_insurance`, `exchange_car` | Finance |
| `ev_range_check`, `ev_trip_plan`, `find_charger` | EV Advisor |
| `book_test_drive`, `reserve_vehicle` | Sales |
| `subscription_quote`, `draft_subscription` | Subscription |
| `service_status`, `book_service`, `explain_invoice` | Service |
| `fetch_document`, `download_document` | Documents |
| `roadside_emergency`, `rsa_dispatch` | Roadside |
| `smalltalk` | (no sub-agent — Synthesizer responds directly) |
| `out_of_scope` | (Synthesizer escorts user back to scope) |

**Multi-intent example:** *"Curvv EV around 18 lakhs, Bangalore commute, monthly Mysore trip"* → `[get_price, get_emi, ev_trip_plan]` → fans out to Sales + Finance + EV Advisor simultaneously.

### 2.3 Parallel dispatch

The dispatch node uses `asyncio.gather` to run sub-agents concurrently. Each sub-agent is itself a LangGraph subgraph or a function with bound tools — the parent graph treats them as black-box async callables.

```python
async def run_parallel_dispatch(state: ConciergeState) -> dict:
    tasks = {
        name: SUB_AGENT_REGISTRY[name].invoke(state)
        for name in state["active_sub_agents"]
    }
    results = await asyncio.gather(*tasks.values(), return_exceptions=True)
    outputs = dict(zip(tasks.keys(), results))
    # Failures are captured per sub-agent and surfaced to the Synthesizer,
    # which decides whether to apologize, retry, or omit.
    return {"sub_agent_outputs": outputs}
```

**Timeout policy:** each sub-agent has a 5s soft timeout and 8s hard timeout. On soft timeout, the Synthesizer gets the partial output and a `partial=True` flag; on hard timeout the sub-agent's slice is dropped and the Synthesizer apologizes for that domain only.

### 2.4 Synthesis

The Synthesizer composes one coherent reply from the sub-agent outputs. It is **the only stage that talks to the customer**. Sub-agents return structured data plus a short natural-language summary; the Synthesizer weaves these into one voice.

The Synthesizer also decides the **visual payload** — which screen/component the frontend should render alongside the spoken/typed reply. See §6 for the payload contract.

---

## 3. Sub-agent shape

Every sub-agent (Sales, Finance, EV Advisor, Subscription, Service, Documents, Roadside) has the same shape:

```python
class SubAgent:
    name: str
    system_prompt: str                # file: agents/{name}/prompt.md
    tools: list[Tool]                 # subset of the tool registry
    output_schema: type[BaseModel]    # pydantic — what the sub-agent must return

    async def invoke(self, state: ConciergeState) -> SubAgentOutput:
        # 1. Build a focused context (only what this sub-agent needs)
        # 2. Call Gemini with tools bound
        # 3. Loop on tool calls until model returns a final structured output
        # 4. Return SubAgentOutput
```

Output schema:

```python
class SubAgentOutput(BaseModel):
    summary: str                      # 1-3 sentences for the Synthesizer to weave
    structured: dict                  # the actual numbers/data the UI will render
    visual_hint: str | None           # e.g. "model_card", "emi_panel", "trip_map"
    pending_confirmations: list[GatedAction] = []
    tool_calls_made: list[ToolCall]   # for audit
    partial: bool = False             # true if this output is from a soft timeout
```

---

## 4. The tool registry

Every tool in the system is registered with **reversibility tagging** enforced at the registry level, not in agent prompts. The agent cannot bypass a `gated` tag by asking nicely.

```python
class ReversibilityTag(str, Enum):
    READ_ONLY = "read_only"      # green   — runs immediately
    REVERSIBLE = "reversible"    # amber   — runs, but undo window applies
    GATED = "gated"              # red     — requires explicit user confirmation

@dataclass
class Tool:
    name: str
    description: str               # shown to the agent
    parameters: type[BaseModel]
    reversibility: ReversibilityTag
    handler: Callable[..., Awaitable[dict]]
    owner_agent: str               # e.g. "sales", "finance"
```

### 4.1 Reversibility enforcement

```python
async def execute_tool(tool: Tool, args: BaseModel, ctx: ToolContext) -> dict:
    audit.log("tool.invoke", tool=tool.name, reversibility=tool.reversibility, args=args)

    if tool.reversibility == ReversibilityTag.GATED:
        if not ctx.gated_confirmation_token:
            # Agent cannot execute. Instead, surface a GatedAction back to the UI.
            return GATED_PENDING(tool, args)
        if not verify_confirmation(ctx.gated_confirmation_token, tool, args):
            raise GatedConfirmationInvalid

    result = await tool.handler(**args.dict())
    audit.log("tool.result", tool=tool.name, latency_ms=...)

    if tool.reversibility == ReversibilityTag.REVERSIBLE:
        register_undo_window(result, ttl_seconds=86400)

    return result
```

### 4.2 Tool catalog (summary; full table in AGENTS.md)

| Tool | Owner | Reversibility |
|---|---|---|
| `get_models`, `get_variant`, `get_on_road_price`, `compare_models`, `get_360_images` | Sales | read_only |
| `book_test_drive`, `reserve_vehicle` | Sales | reversible, gated |
| `get_emi_quote`, `get_insurance_quote`, `get_exchange_valuation` | Finance | read_only |
| `apply_for_loan`, `get_insurance_binder` | Finance | reversible |
| `get_charging_stations`, `plan_ev_trip`, `get_battery_health`, `get_tco_comparison` | EV Advisor | read_only |
| `reserve_charger` | EV Advisor | reversible |
| `get_subscription_quote`, `compare_subscription_tenures` | Subscription | read_only |
| `draft_subscription_contract` | Subscription | gated |
| `get_service_status`, `get_service_slots`, `explain_invoice_line` | Service | read_only |
| `book_service_slot`, `request_technician_callback` | Service | reversible |
| `list_documents`, `fetch_document_url` | Documents | read_only |
| `dispatch_rsa`, `cancel_rsa_dispatch` | Roadside | gated, reversible |
| `generate_visual` | (shared) | read_only |
| `get_static_map`, `get_route_polyline` | (shared) | read_only |

---

## 5. Provider routing & fallback

### 5.1 Primary: Gemini 2.5 Pro

All agent reasoning calls route to Gemini 2.5 Pro by default via the Gemini Enterprise API.

```python
gemini_client = genai.Client(api_key=settings.GEMINI_API_KEY)

response = await gemini_client.aio.models.generate_content(
    model="gemini-2.5-pro",
    contents=messages,
    config=GenerateContentConfig(
        tools=bound_tools,
        tool_config=ToolConfig(function_calling_config=FunctionCallingConfig(mode="AUTO")),
        temperature=0.4,
        response_schema=output_schema if structured else None,
    ),
)
```

### 5.2 Fallback: OpenAI GPT-5

A health-check ping runs against Gemini every 60 seconds. If it fails twice consecutively, or the application throws a `GeminiUnavailable` exception, the **fallback flag** is set in Redis (or Postgres if no Redis) for 5 minutes, during which all agent calls route to GPT-5.

```python
async def call_llm(messages, tools, schema=None):
    if fallback_active():
        return await call_openai(messages, tools, schema)
    try:
        return await call_gemini(messages, tools, schema)
    except (GeminiRateLimitError, GeminiUnavailable):
        set_fallback_active(ttl=300)
        return await call_openai(messages, tools, schema)
```

GPT-5 uses the same tool schemas (OpenAI's function-calling JSON matches Gemini's closely enough that an adapter handles the differences). Identical responses go through the same Synthesizer. The audit log records which provider served each turn.

### 5.3 Image generation

`generate_visual` always routes to Gemini 2.5 Flash Image (Nano Banana). No fallback — if it's down, the agent surfaces the failure ("our image studio is temporarily unavailable; here's a stock photo instead").

### 5.4 Maps

Static maps and route polylines come from the Gemini Maps Platform Static API. Frontend embeds map images directly from signed URLs the backend mints. No client-side Maps JS — keeps the API key server-side.

---

## 6. The visual payload contract

The Synthesizer emits, alongside the text reply, a `VisualPayload` that tells the client *what to render*. Frontend has a static registry mapping payload `type` to React component.

```python
class VisualPayload(BaseModel):
    type: Literal[
        "model_card", "model_comparison", "emi_panel", "insurance_panel",
        "exchange_panel", "subscription_quote", "trip_map",
        "service_status", "document_gallery", "rsa_dispatch",
        "generated_image", "none"
    ]
    data: dict                        # type-specific payload
    layout_hint: Literal["right_panel", "above_chat", "full_screen", "overlay"] = "right_panel"
```

Example — Sales sub-agent returns a model card payload:

```json
{
  "type": "model_card",
  "data": {
    "model_id": "curvv_ev",
    "variant": "Empowered X 55",
    "color": "Empowered Oxide Metallic",
    "image_keys_360": ["curvv-ev", "curvv-ev-frame2", "..."],
    "on_road_price_inr": 2240000,
    "ex_showroom_inr": 1949000,
    "rto_inr": 195000,
    "insurance_handling_inr": 96000,
    "city": "Bangalore"
  },
  "layout_hint": "right_panel"
}
```

The client receives this in the stream alongside the message, and renders `<ModelCard data={payload.data} />`. No client-side LLM. No client-side prompts. The agents own all reasoning; the client renders.

---

## 7. Postgres schema

```sql
-- Customers (seeded from catalog_seed.json for demo)
CREATE TABLE customers (
    id              TEXT PRIMARY KEY,
    name            TEXT NOT NULL,
    phone           TEXT UNIQUE NOT NULL,
    email           TEXT,
    city            TEXT,
    entity          TEXT NOT NULL DEFAULT 'PROSPECT',  -- TMPV | PROSPECT | TML
    language        TEXT DEFAULT 'en-IN',
    created_at      TIMESTAMPTZ DEFAULT NOW()
);

-- Vehicles (owners only)
CREATE TABLE vehicles (
    vin             TEXT PRIMARY KEY,
    customer_id     TEXT NOT NULL REFERENCES customers(id),
    model_id        TEXT NOT NULL,
    variant         TEXT,
    battery_kwh     NUMERIC,
    purchase_date   DATE,
    warranty_until  DATE,
    raw             JSONB
);

-- Sessions = a continuous browser-tab session
CREATE TABLE sessions (
    id              UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    customer_id     TEXT REFERENCES customers(id),   -- null = anonymous
    started_at      TIMESTAMPTZ DEFAULT NOW(),
    ended_at        TIMESTAMPTZ,
    user_agent      TEXT,
    locale          TEXT DEFAULT 'en-IN'
);

-- Conversation turns
CREATE TABLE turns (
    id              UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    session_id      UUID NOT NULL REFERENCES sessions(id),
    role            TEXT NOT NULL,   -- 'user' | 'concierge'
    text            TEXT NOT NULL,
    visual_payload  JSONB,
    provider_used   TEXT,            -- 'gemini-2.5-pro' | 'gpt-5'
    latency_ms      JSONB,           -- per-stage timings
    created_at      TIMESTAMPTZ DEFAULT NOW()
);

-- LangGraph checkpointer table (managed by langgraph.checkpoint.postgres)
CREATE TABLE checkpoints (
    thread_id       TEXT NOT NULL,
    checkpoint_ns   TEXT NOT NULL DEFAULT '',
    checkpoint_id   TEXT NOT NULL,
    parent_id       TEXT,
    type            TEXT,
    checkpoint      JSONB NOT NULL,
    metadata        JSONB,
    PRIMARY KEY (thread_id, checkpoint_ns, checkpoint_id)
);

-- Audit log (append-only)
CREATE TABLE audit_events (
    id              BIGSERIAL PRIMARY KEY,
    session_id      UUID,
    turn_id         UUID,
    event_type      TEXT NOT NULL,
        -- 'session.start' | 'turn.start' | 'intent.extracted'
        -- 'subagent.invoke' | 'subagent.complete'
        -- 'tool.invoke' | 'tool.result' | 'tool.error'
        -- 'gated.surfaced' | 'gated.confirmed' | 'gated.cancelled'
        -- 'provider.fallback' | 'turn.complete' | 'session.end'
    agent           TEXT,
    tool            TEXT,
    reversibility   TEXT,
    payload         JSONB,
    customer_id_hash TEXT,           -- SHA-256 of customer_id (privacy-safe display)
    latency_ms      INT,
    created_at      TIMESTAMPTZ DEFAULT NOW()
);
CREATE INDEX audit_events_session_idx ON audit_events(session_id);
CREATE INDEX audit_events_created_idx ON audit_events(created_at DESC);

-- Bookings (test drives, service slots, reservations)
CREATE TABLE bookings (
    id              UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    customer_id     TEXT NOT NULL REFERENCES customers(id),
    type            TEXT NOT NULL,   -- 'test_drive' | 'service' | 'reservation' | 'rsa' | 'charger'
    status          TEXT NOT NULL,   -- 'pending' | 'confirmed' | 'cancelled' | 'completed'
    payload         JSONB NOT NULL,
    reversible_until TIMESTAMPTZ,    -- undo window for reversible bookings
    created_at      TIMESTAMPTZ DEFAULT NOW(),
    updated_at      TIMESTAMPTZ DEFAULT NOW()
);

-- Gated confirmation tokens (short-lived)
CREATE TABLE gated_tokens (
    token           TEXT PRIMARY KEY,
    session_id      UUID NOT NULL,
    tool_name       TEXT NOT NULL,
    args_hash       TEXT NOT NULL,   -- SHA-256 of canonicalized args
    expires_at      TIMESTAMPTZ NOT NULL,
    consumed_at     TIMESTAMPTZ
);
```

---

## 8. FastAPI surface

```
POST   /api/sessions                       — create a session
GET    /api/sessions/{id}                  — fetch session + turns
DELETE /api/sessions/{id}                  — end a session

POST   /api/sessions/{id}/turns            — submit a user turn (text or audio)
                                             returns streaming SSE/WebSocket response

POST   /api/sessions/{id}/confirm          — submit a gated confirmation token
                                             (called when user clicks Confirm on a gated action)

GET    /api/catalog/models                 — full catalog (cached, 5min TTL)
GET    /api/catalog/models/{id}            — single model
GET    /api/catalog/models/{id}/360        — Scene7 image sequence URLs

POST   /api/visualize/generate             — kick off Gemini Image generation
GET    /api/visualize/{job_id}             — poll for result

GET    /api/maps/static                    — proxied static map URL (signed)
GET    /api/maps/route                     — proxied route polyline

GET    /api/admin/audit                    — audit log query (filter, paginate)
GET    /api/admin/live                     — SSE stream of live agent activity
GET    /api/admin/anomalies                — current anomalies queue

GET    /api/health                         — liveness
GET    /api/health/providers               — Gemini + OpenAI + Gemini Image status
```

### 8.1 Streaming turn responses

The `POST /api/sessions/{id}/turns` endpoint returns Server-Sent Events. Event types streamed back:

```
event: intent.extracted
data: {"intents": [...], "entities": {...}}

event: subagent.started
data: {"name": "sales"}

event: subagent.partial
data: {"name": "sales", "summary": "Found 2 variants..."}

event: subagent.complete
data: {"name": "sales", "output": {...}}

event: token.delta
data: {"text": "Excellent choice..."}

event: visual.payload
data: {"type": "model_card", "data": {...}}

event: gated.surfaced
data: {"token": "...", "tool": "reserve_vehicle", "summary": "Reserve Curvv EV for ₹25,000"}

event: turn.complete
data: {"turn_id": "...", "latency_ms": {...}}
```

The client renders progressively as events arrive.

---

## 9. Voice loop

For the first build, voice uses the browser's native APIs:

- **Input:** `webkitSpeechRecognition` / `SpeechRecognition` (continuous: false, interimResults: true) — feeds the text to the turn endpoint
- **Output:** Browser `SpeechSynthesisUtterance` with a voice preference for `en-IN`

The audio never leaves the browser in this build, except as text. This keeps the privacy story clean and the architecture simple.

### 9.1 Production upgrade path (documented, not built)

When voice quality matters more than convenience:
- **Input:** stream audio to FastAPI → forward to **OpenAI Whisper** (`whisper-1`) → text to LangGraph
- **Output:** Synthesizer text → **Gemini TTS** or **ElevenLabs** → audio stream to client

This swap is a single adapter behind `VoiceTranscriber` and `VoiceSynthesizer` interfaces. The agent layer doesn't change.

---

## 10. Visualizer pipeline

The "See your family in the Tata" feature:

```
1. User: "Show me my family in a Tata Harrier on a road trip"
2. Concierge → Sales sub-agent extracts: model=harrier, scene=road_trip, family=true
3. Sales sub-agent invokes `generate_visual` tool with a structured prompt
4. Tool calls Gemini 2.5 Flash Image with:
   - Base prompt template (locked in code)
   - Model interior reference image (from Scene7)
   - Scene context (road_trip, sunset, mountains)
   - Generates 3 variants
5. Returns URLs to client; client renders Stitch S3 layout with provenance pills
6. User can: Regenerate, Try different scene, Save, Share, Email
```

**Provenance is non-negotiable.** Every generated image carries a visible "Concept · AI-generated" pill in the UI and a metadata watermark in the file. No exceptions, regardless of customer request.

**Safety:** prompts run through a content filter before hitting Gemini. The filter rejects requests for non-Tata vehicles, real Tata employees' likenesses, inappropriate scenes (violence, sexualization), or any prompt mentioning a real third-party brand vehicle.

---

## 11. Sessions, identity, and the Concierge memory

The Concierge has memory **within a session** via LangGraph's Postgres checkpointer. Across sessions, the customer's vehicle and prior bookings are looked up at session start.

**Anonymous prospects** (Priya persona) get a session ID but no `customer_id`. They can still use Sales, Finance, EV Advisor, and Subscription — anything that doesn't require a vehicle on file. Service, Documents, and Roadside refuse to act without authentication and ask for phone OTP.

**Authentication** is placeholder (per user decision); when implemented, it lifts the anonymous → owner gate.

---

## 12. The Supervisor

`SystemSupervisor` is not a chat agent. It's a background process that:

1. Reads the `audit_events` table on a rolling window (last 60 minutes)
2. Computes routing accuracy, tool error rates, gated confirmation rates, latency percentiles
3. Detects anomalies via simple thresholds (configurable):
   - Routing accuracy <90% over 10+ turns
   - Tool error rate >5% on any single tool
   - Latency p95 >2.5s on any sub-agent
   - More than 3 unconfirmed gated actions pending
4. Writes findings to the `anomalies` table, surfaced on `/admin`

The Supervisor is **stateful but non-interactive** — it doesn't itself call agents or tools. It watches.

---

## 13. Failure modes and how the system behaves

| Failure | Behavior |
|---|---|
| Gemini rate-limited | Auto-fallback to GPT-5; audit logs `provider.fallback` |
| Gemini Image down | `generate_visual` returns a graceful failure; Synthesizer apologizes for that capability only |
| Maps API down | Sub-agent renders without map; surface text directions only |
| Tool call hard-timeout | That sub-agent's slice marked `partial=True`; Synthesizer continues |
| Sub-agent throws | That slice dropped; Synthesizer apologizes for that domain, continues others |
| Catalog stale | Falls back to seeded JSON; Supervisor flags catalog staleness in anomalies |
| Customer phone not recognized | Treated as anonymous prospect; restricted sub-agents request OTP |
| Gated action timeout | Token expires after 5 minutes; agent must re-ask if user returns |

---

## 14. Project layout

```
tata-concierge/
├── frontend/                              # Next.js 15 App Router
│   ├── app/
│   │   ├── page.tsx                       # / (landing)
│   │   ├── concierge/page.tsx
│   │   ├── visualize/page.tsx
│   │   ├── service/page.tsx
│   │   ├── documents/page.tsx
│   │   ├── roadside/page.tsx
│   │   ├── subscription/page.tsx
│   │   ├── ev-trip/page.tsx
│   │   ├── finance/page.tsx
│   │   └── admin/page.tsx
│   ├── components/
│   │   ├── concierge/                     # voice button, transcript, chat input
│   │   ├── visual/                        # model card, EMI panel, trip map, etc.
│   │   ├── design-system/                 # primitives matching Stitch tokens
│   │   └── admin/
│   ├── lib/
│   │   ├── stream-client.ts               # SSE handling
│   │   ├── voice.ts                       # browser speech APIs
│   │   └── api.ts                         # typed API client
│   └── tailwind.config.ts
│
├── backend/                               # Python + FastAPI
│   ├── app/
│   │   ├── main.py                        # FastAPI app
│   │   ├── api/                           # routers
│   │   │   ├── sessions.py
│   │   │   ├── turns.py
│   │   │   ├── catalog.py
│   │   │   ├── visualize.py
│   │   │   ├── maps.py
│   │   │   └── admin.py
│   │   ├── graphs/
│   │   │   ├── concierge.py               # the main LangGraph graph
│   │   │   └── state.py                   # ConciergeState
│   │   ├── agents/
│   │   │   ├── intent_router.py
│   │   │   ├── synthesizer.py
│   │   │   ├── sales/
│   │   │   ├── finance/
│   │   │   ├── ev_advisor/
│   │   │   ├── subscription/
│   │   │   ├── service/
│   │   │   ├── documents/
│   │   │   └── roadside/
│   │   ├── tools/
│   │   │   ├── registry.py                # ReversibilityTag enforcement
│   │   │   ├── sales_tools.py
│   │   │   ├── finance_tools.py
│   │   │   ├── ev_tools.py
│   │   │   ├── subscription_tools.py
│   │   │   ├── service_tools.py
│   │   │   ├── documents_tools.py
│   │   │   ├── roadside_tools.py
│   │   │   └── shared_tools.py            # generate_visual, maps
│   │   ├── adapters/                      # mocked partner APIs
│   │   │   ├── tata_capital.py
│   │   │   ├── tata_aig.py
│   │   │   ├── orix.py
│   │   │   ├── tata_power_ez.py
│   │   │   └── dealer_dms.py
│   │   ├── providers/
│   │   │   ├── gemini.py
│   │   │   ├── openai_fallback.py
│   │   │   ├── gemini_image.py
│   │   │   └── gemini_maps.py
│   │   ├── audit/
│   │   │   └── logger.py
│   │   ├── supervisor/
│   │   │   └── watcher.py                 # background anomaly detector
│   │   ├── db/
│   │   │   ├── models.py                  # SQLAlchemy
│   │   │   └── session.py
│   │   └── config.py                      # pydantic settings
│   ├── alembic/
│   ├── tests/
│   └── pyproject.toml
│
├── data/
│   ├── catalog_seed.json                  # real Tata data, verified
│   └── seed.py                            # loads catalog + demo customers into Postgres
│
├── stitch/                                # reference UI from Stitch (DO NOT modify)
│   ├── batch_1/                           # landing, conversation, family
│   └── batch_2/                           # service, documents, roadside, subscription, EV, finance, admin
│
├── examples/
│   └── concierge_graph.py                 # full LangGraph reference implementation
│
├── docker-compose.yml                     # Postgres + backend + frontend
├── Makefile                               # make dev / make test / make verify
└── README.md
```

---

## 15. What Claude Code must internalize before writing code

1. **Don't deviate from this graph shape.** Concierge has three nodes. Period. If you find yourself adding a fourth node "to handle X," X belongs in a sub-agent or a tool, not the orchestrator graph.
2. **All tool calls go through the registry.** No agent makes raw HTTP calls or DB queries. The adapter layer is the only place that talks to the world (or to mocks).
3. **The audit log is not optional.** Every state transition writes an event. The Supervisor depends on this. The admin UI depends on this. A turn with no audit events is a bug.
4. **Streaming first.** Never batch up a full reply and send it at the end. The user must see the agent thinking. Use SSE events at every stage.
5. **Provider fallback is in one place.** `providers/gemini.py` and `providers/openai_fallback.py` are the *only* files that talk to LLMs. Everything else calls `call_llm(...)`.

Read `AGENTS.md` next for the specific charter of each of the 9 agents.
