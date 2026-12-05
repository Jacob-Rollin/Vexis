# Cutting GitHub Release `v0.2.64`

Desktop version is `0.2.64` in `apps/desktop/package.json`. Auto-update reads **GitHub Releases** (`latest.yml` + NSIS).

**Why 0.2.64:** Polish merge (#256) — RA harvest idle Free-tier wins (skip Worker when Convex already has hardcore rows, debounce/stabilize `raGameKey`, 12m idle client TTL).

## What’s in 0.2.64

1. **Idle RA harvest skip** — when last-good hardcore badges are already in Convex / progressStore, skip `/api/ra-progress` for that game.
2. **`raGameKey` stability** — unique sorted membership + 2s debounce so scrape order churn does not restart MedalRuntime harvest.
3. **Idle-only positive TTL** — `RA_PROGRESS_CLIENT_IDLE_TTL_MS` = 12m (`fresh` mid-play keeps the short 2m window).
4. **Dogfood floor** — `DOGFOOD_MIN_VERSION = 0.2.64`.

## Build artifacts

```bash
pnpm install
pnpm dist:desktop
```

| File | Role |
|------|------|
| `*-0.2.64-win-x64.exe` | NSIS installer |
| `*-0.2.64-portable.exe` | Sideload |
| `latest.yml` | electron-updater feed |

```bash
# pragma: allowlist secret — artifact names use productName
gh release create v0.2.64 \
  apps/desktop/release/Vexis-0.2.64-win-x64.exe \  # pragma: allowlist secret
  apps/desktop/release/Vexis-0.2.64-win-x64.exe.blockmap \  # pragma: allowlist secret
  apps/desktop/release/latest.yml \
  apps/desktop/release/Vexis-0.2.64-portable.exe \  # pragma: allowlist secret
  --title "v0.2.64" \
  --notes-file docs/release-v0.2.64.md
```

Tag **`v0.2.64`** must match `package.json` version for electron-updater. **Publish** the release (do not leave draft).

## Dogfood

1. Prefer NSIS: install the `0.2.64` win-x64 exe, or update from 0.2.63 via System → About / launch modal.
2. RA-linked idle: library catch-up should not re-hit Worker for games already imported to Convex.
3. Mid-play / post-session still use `fresh: true` for live unlocks.
4. Home/Library ambient banners remain local-disk only (unchanged).

Companion download (NSIS):

https://github.com/Jacob-Rollin/Vexis/releases/download/v0.2.64/Vexis-0.2.64-win-x64.exe  # pragma: allowlist secret
