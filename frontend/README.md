# Tata Motors Sales Concierge — Frontend

Next.js 15 App Router + TypeScript + Tailwind CSS frontend for the Tata Motors Sales Concierge.

## Getting started

```bash
# From the repo root
pnpm install          # installs all workspace deps
pnpm dev              # starts Next.js on http://localhost:3000

# Or from this directory
cd frontend
pnpm install
pnpm dev
```

## Scripts

| Command | Description |
|---|---|
| `pnpm dev` | Development server on :3000 with HMR |
| `pnpm build` | Production build |
| `pnpm start` | Serve production build |
| `pnpm lint` | ESLint via `next lint` |
| `pnpm typecheck` | TypeScript check via `tsc --noEmit` |
| `pnpm test` | Unit tests via Vitest + Testing Library |

## Design system tokens

All design tokens live in `tailwind.config.ts`. They come directly from `docs/UI.md §2` (Material 3 token names). Do not edit them without updating that doc too.

Key token groups:
- `colors.*` — full M3 palette (surfaces, on-*, containers, inverse-*, outline-*) pinned to Batch 1 palette
- `fontFamily.*` — display, body, mono
- `fontSize.*` — display-lg through label-mono with all line-height, tracking, weight baked in
- `spacing.*` — unit-xs (4px) through unit-xl (48px)
- `borderRadius.*` — sm (2px) through full (9999px)
- `boxShadow.float` — single allowed soft shadow for floating elements only

## Why three fonts?

| Font | Role | Weight |
|---|---|---|
| **Manrope** | Page titles, hero headlines, section headers, big prices | 800 (extrabold) |
| **Plus Jakarta Sans** | Body copy, transcript bubbles, UI labels, button text | 400/500/700 |
| **Geist Mono** | Prices, VINs, dates, IDs, latency numbers, status pills | 500 |

Plus Material Symbols Outlined for icons (loaded as a variable font from Google Fonts).

## Component locations

- `components/design-system/` — brand primitives (TopBar, BrandStripe, EntityBadge, ProvenancePill, MaterialIcon)
- `components/concierge/` — conversation primitives (TranscriptBubble, TypingIndicator, VoiceButton, ChatInput, GatedActionPrompt)
- `components/visual/` — visual payload renderers (ModelCard, EmiPanelMini, VisualPayloadRenderer, VariantPicker, ColorSwatchRow)
- `lib/cn.ts` — `cn()` utility (clsx + tailwind-merge)
- `lib/types.ts` — shared domain types (VisualPayload, Turn, GatedAction, etc.)
- `lib/api.ts` — typed REST API client (createSession, getSession, endSession, confirmGated)
- `lib/stream-client.ts` — SSE streaming client using fetch + ReadableStream
- `lib/voice.ts` — browser voice helpers (SpeechRecognition + SpeechSynthesisUtterance)
- `lib/store.ts` — Zustand conversation store
- `lib/useTurnStream.ts` — React hook that dispatches SSE events into the store
- `lib/scene7.ts` — Scene7 CDN URL builder for vehicle images
- `app/` — Next.js App Router pages and layouts

## Routes

| Route | Description |
|---|---|
| `/` | Landing page — CTA to `/concierge` |
| `/concierge` | Active conversation surface — full SSE streaming, voice input/output, visual payload panel |

## The /concierge route

Split layout: left panel shows the current visual payload (ModelCard by default), right panel shows the conversation transcript and chat input.

Behavior:
1. On mount, `createSession()` is called to get a session ID from the backend.
2. A greeting concierge bubble is animated in with token-by-token streaming.
3. Every user turn calls `useTurnStream.send(text)`, which internally calls `streamTurn()` and dispatches each SSE event into the Zustand store.
4. `token.delta` events update the streaming concierge bubble in real time.
5. `visual.payload` events cross-fade the left panel to the matching component (200ms).
6. `turn.complete` finalizes the bubble and calls `speak()` to synthesize the reply via browser TTS.
7. `gated.surfaced` events show `GatedActionPrompt` and disable further input.

## Streaming hook contract

```ts
const { send, isStreaming } = useTurnStream(sessionId);
send("Show me the Nexon EV");
```

The hook reads SSE events from `streamTurn()` (a `fetch`-based SSE client) and dispatches them into the Zustand store. No polling, no REST call for the full response — everything is streamed.

## Voice API requirements

Voice input uses `window.SpeechRecognition` / `window.webkitSpeechRecognition`:
- **Chrome** — full support
- **Edge** — full support
- **Safari** — limited support (continuous mode not supported)
- **Firefox** — no support (gracefully degraded to text-only)

Voice output uses `window.SpeechSynthesisUtterance` with `lang: "en-IN"`:
- Supported in all major browsers.
- Best quality in Chrome with a native en-IN voice installed.

If voice is unavailable, the UI falls back to text-only mode without any error shown to the user.

## Environment variables

| Variable | Default | Description |
|---|---|---|
| `NEXT_PUBLIC_BACKEND_URL` | `http://localhost:8000` | Backend API base URL |

## Architecture notes

- All components are React Server Components by default. Only add `"use client"` when a component needs browser APIs or interactivity.
- All colors via Tailwind tokens only — never raw hex.
- The Tailwind config is the single source of truth for design tokens.
- All state lives in Zustand. No React Context API.
