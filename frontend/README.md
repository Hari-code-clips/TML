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
- `lib/cn.ts` — `cn()` utility (clsx + tailwind-merge)
- `app/` — Next.js App Router pages and layouts

## Architecture notes

- All components are React Server Components by default. Only add `"use client"` when a component needs browser APIs or interactivity.
- All colors via Tailwind tokens only — never raw hex.
- The Tailwind config is the single source of truth for design tokens.
