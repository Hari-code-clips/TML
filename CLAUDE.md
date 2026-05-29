# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## Repository orientation

The product is `tata-concierge/` — a Tata Motors Sales Concierge web app: a Next.js client talks to a FastAPI backend, which routes each user turn through a **LangGraph** state graph whose nodes are agents and tools. Parent folders (`files/`, the WhatsApp dump, `files.zip`) hold reference material; the code lives only under `tata-concierge/`. Run all commands from that directory.

## Required reading order

Before changing anything non-trivial, read the docs in this order (they reference each other and BUILD.md assumes you've read the first four):

1. `docs/PRD.md` — product scope
2. `docs/ARCHITECTURE.md` — LangGraph spine, FastAPI surface, Postgres schema, provider routing (authoritative contracts)
3. `docs/AGENTS.md` — charters and tool tables for each sub-agent
4. `docs/UI.md` — design tokens and the Stitch screens
5. `docs/BUILD.md` — 12 sequenced milestones with verification commands

`examples/concierge_graph.py` is the reference implementation of the graph; the live code in `backend/app/graphs/concierge.py` mirrors its structure.

## Common commands

All targets run from `tata-concierge/`. `uv` and `pnpm` are auto-detected; if absent, the Makefile falls back to venv+pip and npm.

```bash
make install         # backend (uv sync) + frontend (pnpm install)
make db-up           # start Postgres 16 via docker-compose and wait for ready
make migrate         # alembic upgrade head
make seed            # load data/catalog_seed.json + demo customers
make dev             # db-up, then backend (:8000) and frontend (:3000) in parallel (make -j 2)
make dev-backend     # uvicorn app.main:app --reload --port 8000
make dev-frontend    # next dev
make test            # backend pytest + frontend vitest
make db-reset        # DESTRUCTIVE — drops volume, re-migrates, re-seeds
make verify-m1..m4   # milestone verification scripts in scripts/verify_mN.sh
```

Backend-only invocations (from `backend/`):
- Single test: `uv run pytest tests/test_m3_graph.py::test_name -v`
- Lint: `uv run ruff check .` (ruff config in `pyproject.toml`: line-length 100, target py312)
- Migration: `uv run alembic revision --autogenerate -m "msg"` then `uv run alembic upgrade head`

Frontend-only (from `frontend/`):
- Typecheck: `pnpm typecheck` (`tsc --noEmit`)
- Lint: `pnpm lint` (`next lint`)
- Unit tests: `pnpm test` (vitest, jsdom env)
- E2E: `pnpm test:e2e` (Playwright; reports in `playwright-report/`)

The verification scripts (`scripts/verify_mN.sh`) assume the backend is running. They use `curl`/`jq` for HTTP checks and `psql` for DB assertions, and skip DB checks gracefully if `psql` is unreachable.

## Architecture — the parts that span multiple files

**The LangGraph spine is fixed.** `backend/app/graphs/concierge.py` compiles a three-node graph: `intent_router → dispatch → synthesizer → END`. Do not add nodes to this graph — sub-agent work happens inside the `dispatch` node, which `asyncio.gather`s the active sub-agents in parallel. State schema lives in `app/graphs/state.py` (`ConciergeState` TypedDict).

**Graph is a process-wide singleton.** `get_or_build_graph()` in `graphs/concierge.py` builds it once on startup and holds the `AsyncPostgresSaver` checkpointer's async context manager open for the lifetime of the process. Do not exit that context manually — closing it kills the pool and every subsequent turn errors with "the connection is closed".

**Agents self-register at import time.** `backend/app/main.py` does `import app.tools` and `import app.agents` (both `# noqa: F401`) precisely to trigger the side-effecting `register_tool` / `register_sub_agent` calls in each submodule. New tools/agents must register themselves the same way — there is no central wiring file. The registries are `app/tools/registry.py` (`TOOL_REGISTRY`) and `app/agents/registry.py` (`SUB_AGENT_REGISTRY`, `SUB_AGENT_CATALOG`).

**Sub-agents share one shape.** Every sub-agent extends `app/agents/base.py:BaseSubAgent` with a `system_prompt` (file: `agents/{name}/prompt.md`), a `tools` list (names referenced from `TOOL_REGISTRY`), and an `output_schema` (pydantic). Each agent lives in its own folder: `agent.py`, `output_schema.py`, `prompt.md`. The synthesizer is the **only** stage that talks to the customer; sub-agents return structured `SubAgentOutput` data plus a 1–3 sentence summary.

**Tool reversibility is enforced by the registry, not prompts.** Tools are tagged `READ_ONLY` / `REVERSIBLE` / `GATED`. `GATED` tools cannot execute without a `gated_confirmation_token` in `ToolContext` — the agent cannot bypass this by asking nicely. Reversible tools register an undo window. Every `tool.invoke` and `tool.result` writes to `audit_events`.

**Provider routing has a fallback flag.** `app/providers/llm.py` calls Gemini 2.5 Pro by default; on `GeminiRateLimitError` / `GeminiUnavailable` (or `PROVIDER_FALLBACK_KILLSWITCH=true`), it flips to OpenAI GPT-5 for ~5 minutes. When `PROVIDER_USE_MOCKS=true`, all provider calls return deterministic mocked content from `app/providers/mock.py` — this is the keyless dev default in `.env.example`, and is what tests and the verify scripts assume.

**External integrations are mocked.** Tata Capital, Tata AIG, Orix, Tata Power EZ, dealer DMS, iRA telemetry — all return realistic shaped data from `backend/app/adapters/`. Real integrations are a follow-up project; do not add network calls to those services.

**Streaming is non-negotiable.** Every agent turn streams via SSE (`sse-starlette`). Don't batch up a full reply. The streaming client lives in `frontend/lib/stream-client.ts` and `useTurnStream*.ts`.

**Audit log is non-negotiable.** Every state transition and tool call writes to `audit_events` via `app/audit/logger.py` (`audit.log(event_type, **payload)`, fire-and-forget background task). A turn with no audit entries is a bug.

**Background services start in the FastAPI lifespan.** `app/main.py:lifespan` builds the graph, starts the APScheduler (proactive agents + supervisor + policy tuner, in `app/scheduler/`), and starts the Customer Profile Agent listener (`app/agents/customer_profile_agent.py`). Failures here are logged as warnings, not raised — the app keeps booting.

**Visual payloads drive the UI.** The synthesizer emits a `VisualPayload` (`type`, `data`, `layout_hint`) alongside its text. The frontend has a static registry (`frontend/components/visual/`) mapping payload `type` to React component. If you add a new visual type, you must add it on both sides.

## Build discipline (from BUILD.md)

- **Vertical slices, not horizontal sweeps.** A previous attempt failed because everything was scaffolded at once. Get one sub-agent end-to-end (Sales) before scaffolding the next. The repo's current shipped scope is M1–M4; M5–M12 are documented extension points.
- **Don't start milestone N+1 with M_N broken.** Run `make verify-mN` after every milestone.
- **Lift, don't redesign Stitch references.** The HTML in `stitch/` is authoritative for layout and spacing — convert to React, don't reinvent.

## Stack and conventions

- Backend: Python 3.12, FastAPI (async), SQLAlchemy 2.0 async with asyncpg, Alembic, LangGraph + `langgraph-checkpoint-postgres`, `google-genai`, `openai`, structlog, sse-starlette, APScheduler. Routes mount under `/api` from `app/main.py` (the `visualize` router is the exception — it mounts at root).
- Frontend: Next.js 15 App Router, React 19, TypeScript, Tailwind, Zustand, TanStack Query. App routes are colocated under `frontend/app/<route>/`; shared UI lives in `frontend/components/{design-system,concierge,visual,admin,auth,plus}`.
- Database URLs: SQLAlchemy uses `postgresql+asyncpg://…` (`DATABASE_URL`); the LangGraph checkpointer uses the plain `postgresql://…` form (`LANGGRAPH_CHECKPOINT_PG_URL`). Keep them in sync.
- Auth: JWT secret in `AUTH_JWT_SECRET`. The default dev value (`dev-secret-do-not-use-in-production-change-me-now`) is intentionally noisy — startup logs a warning, and `ENVIRONMENT=production` with the default raises. Don't silence either.
