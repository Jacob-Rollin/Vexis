# Retro Gaming UI

Unified Retro Console OS & Social Gaming Platform — companion web app (Next.js) + Windows desktop launcher (Electron) + Supabase backend.

**Phase 1:** monorepo scaffold, shared dark console theme, Supabase schema + RLS. Desktop gamepad nav / emulator launcher and full social UI land in later phases.

## Legal notice (bring-your-own files)

This software is a **bring-your-own-files** frontend and social platform only.

- **Do not** include, download, bundle, or link to copyrighted ROMs, ISOs, or console BIOS files.
- Users supply their own legally obtained game files and emulator binaries locally.
- The catalog (`games_library`) stores metadata only — never binary game assets.

## Prerequisites

- Node.js 20+
- [pnpm](https://pnpm.io) 10+ (`corepack enable` then `corepack prepare pnpm@10.33.4 --activate`)

## Setup

```bash
pnpm install
```

Copy env templates when you wire Supabase (Phase 3+):

```bash
cp apps/web/.env.example apps/web/.env.local
cp apps/desktop/.env.example apps/desktop/.env
```

## Develop

**Web companion** (Next.js App Router):

```bash
pnpm dev:web
# http://localhost:3000
```

**Desktop launcher** (Electron + Vite):

```bash
pnpm dev:desktop
```

## Build / typecheck

```bash
pnpm typecheck
pnpm build:web
pnpm build:desktop
```

## Monorepo layout

| Path | Role |
|------|------|
| `apps/web` | Next.js companion (auth, friends, chat — later phases) |
| `apps/desktop` | Electron console launcher (gamepad / emulator — Phase 2+) |
| `packages/shared` | Types, theme tokens, Supabase client stub, gamepad hook stubs |
| `supabase/migrations` | Postgres schema, RLS, profile bootstrap trigger |

## Supabase

Apply migrations from `supabase/migrations/` with the [Supabase CLI](https://supabase.com/docs/guides/cli) or SQL editor against your project. Phase 1 ships the full core schema; app features that consume it arrive in Phases 2–4.
