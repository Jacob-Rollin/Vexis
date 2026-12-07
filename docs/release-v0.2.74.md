# Cutting GitHub Release `v0.2.74`

Desktop version is `0.2.74` in `apps/desktop/package.json`. Auto-update reads **GitHub Releases** (`latest.yml` + NSIS).

**Why 0.2.74:** Ship main through #287 — friends last-online, bounty hide on profile medals, locked `MEDAL_TIER_VX` 15/30/90/250, shared cover/badge heals. Website profile polish is already live; this cut brings matching shared/desktop clients.

## What’s in 0.2.74

1. **Friends last-online** — Away / derived Offline show relative last-seen via shared `presenceChromeLabel` (desktop Friends rail/chat, Account, Friend Profile, overlay; Appear Offline stays label-only).
2. **Bounty hide on profile medals** — weekly `bounty-*` medals stay off Medals filters / showcase catalogs (profile dropdown still owns the active 3).
3. **`MEDAL_TIER_VX` lock** — standard/enhanced/elite/apex score **15 / 30 / 90 / 250** only (shared catalog + Convex award path); RA rows heal off raw points onto the ladder.
4. **Cover / badge heals (shared)** — RA medal badge URL soft-fill + mangled cover heal helpers used by desktop + web.
5. **Sign-in / RA backfill is idempotent** — `award_key` (and legacy user_medal) hits return `alreadyHad` with **no extra VX write**; `importRaHardcoreBatch` early-returns when `awarded===0` so re-import does not double VX.
6. **Website already live** — Convex heal + web profile/cover/badge work (#278–#287) is on prod web; desktop installer catches clients up.
7. **Dogfood floor** — `DOGFOOD_MIN_VERSION = 0.2.74`.

## Build artifacts

```bash
pnpm install
pnpm dist:desktop
```

| File | Role |
|------|------|
| `*-0.2.74-win-x64.exe` | NSIS installer |
| `*-0.2.74-portable.exe` | Sideload |
| `latest.yml` | electron-updater feed |

```bash
# pragma: allowlist secret — artifact names use productName
gh release create v0.2.74 \
  apps/desktop/release/*-0.2.74-win-x64.exe \
  apps/desktop/release/*-0.2.74-win-x64.exe.blockmap \
  apps/desktop/release/latest.yml \
  apps/desktop/release/*-0.2.74-portable.exe \
  --title "v0.2.74" \
  --notes-file docs/release-v0.2.74.md
```

Tag **`v0.2.74`** must match `package.json` version for electron-updater. **Publish** the release (do not leave draft).

## Dogfood

1. Prefer NSIS: install the `0.2.74` win-x64 exe, or update from 0.2.73 via System → About / launch modal.
2. Friends Away/Offline → relative last-online; Appear Offline stays Offline with no ago leak.
3. Profile Medals never lists weekly bounties; VX toast/ladder matches 15/30/90/250.
4. Sign in / re-link RA → already-owned medals stay `alreadyHad` (no double VX).

Companion download (NSIS): see GitHub Release `v0.2.74` assets (`*-win-x64.exe`).
