# Retro Gaming UI (Vexis)

Unified Retro Console OS & Social Gaming Platform — companion web app (Next.js) + Windows desktop launcher (Electron) + **Appwrite Cloud** backend.

**Desktop console slice:** Xbox Home top-center menu, seamless RetroArch fullscreen Play (`-L` core + appendconfig), Guide menu (Close game / Invite friends / Log out / Quit app) via Xbox Guide · PS · Y or Ctrl+Shift+G, BYO-ROM library, Appwrite social. Core map: `docs/retroarch-cores.md`.

| | |
|--|--|
| Appwrite project | **Vexis** |
| Project ID | `6b0cc6c7002339fafca8` |
| Endpoint | `https://nyc.cloud.appwrite.io/v1` |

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

Copy env templates (endpoint + project ID are prefilled for Vexis):

```bash
cp apps/web/.env.example apps/web/.env.local
cp apps/desktop/.env.example apps/desktop/.env
```

Create the live database / collections / avatars bucket in the Appwrite console — see `appwrite/SCHEMA.md` and the project store doc `vexis-appwrite-setup.md`.

**Medals & VX:** schema + seed + `awardMedal` Function — see `docs/appwrite-medals.md` and run `./appwrite/medals/setup-medals.sh --seed`. UI terms: Medals / VX / Sync Level only (never Trophies / Achievements / Gamerscore).

**Server key:** set `APPWRITE_API_KEY` only in private env (never `NEXT_PUBLIC_*` / `VITE_*`). No key is committed.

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

`pnpm build:web` (alias `pnpm build:pages`) writes a **static export** to `apps/web/out` (`next.config.ts` → `output: "export"`). Live Cloudflare project is **Workers Builds** `vexis` — `apps/web/wrangler.toml` uses `name = "vexis"` + `[assets] directory = "./out"`. **Paste settings:** [`docs/cloudflare-pages.md`](docs/cloudflare-pages.md) — Root `apps/web`; **Deploy = `npx wrangler deploy --config wrangler.toml`** (bare deploy triggers OpenNext/workspace fail; `echo` leaves Hello World).

## Windows desktop installer (electron-builder)

Produces an NSIS `.exe` installer and a portable Windows build under `apps/desktop/release/` (unsigned):

```bash
pnpm dist:desktop
# → release/Vexis-*-win-x64.exe (NSIS) and release/Vexis-*-portable.exe
```

Linux hosts need Wine to cross-build Windows targets. Prefer a Windows box or `windows-latest` CI for releases.

**First Release (`v0.1.0`):** [`docs/release-v0.1.0.md`](docs/release-v0.1.0.md).

**Auto-update:** packaged NSIS builds quietly check GitHub Releases (`Jacob-Rollin/vexis`) and prompt Update / Later. See project store `docs/vexis-downloadable-app.md`.

## Monorepo layout

| Path | Role |
|------|------|
| `apps/web` | Next.js companion (auth + profile stub; friends/chat later) |
| `apps/desktop` | Electron console home (auth, profile, gamepad shell; emulator later) |
| `packages/shared` | Types, theme, Appwrite client + auth helpers, gamepad nav |
| `appwrite/` | Schema + collection ID constants |
| `supabase/archived/` | **Deprecated** Supabase SQL (reference only) |

## Feature → Appwrite (Phase 1 contracts)

| Feature | Appwrite |
|---------|----------|
| Accounts | Auth email/password |
| Profile picture | Storage `avatars` + `profiles.avatar_url` |
| Friends | `friendships` |
| DMs / invites | `messages` |
| Trophies | `user_trophies` |
| Games metadata | `games_library` |
| Favorites / last played | `user_games` (`./appwrite/setup-user-games.sh`) |
| Settings | `profiles` |
| Party stubs | `game_sessions` |
| Voice / stream | WebRTC later (not Appwrite) |

## Appwrite

Phase 1 ships schema documentation, shared client stubs (`createAppwriteClient`), and a one-shot CLI bootstrap:

```bash
appwrite login   # or export APPWRITE_API_KEY=…
./appwrite/bootstrap.sh
```

Creates database `vexis`, all collections/attrs/indexes from `appwrite/SCHEMA.md`, and the `avatars` bucket. Enable Auth email/password in the console after. Full steps: project store `docs/vexis-appwrite-setup.md`.

Phase 2 uses Auth + `profiles` (+ optional `avatars` upload). Friends, trophies, sessions, and emulation arrive in later phases.
