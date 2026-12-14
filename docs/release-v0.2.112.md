# Cutting GitHub Release `v0.2.112`

Desktop version is `0.2.112` in `apps/desktop/package.json`. Auto-update reads **GitHub Releases** (`latest.yml` + NSIS).

**Why 0.2.112:** Batch #370 — Profile header/columns polish + Host Co-Op Guide spectate isolation (non-pause).

## What’s in 0.2.112

1. **Shared profile rails** — hub (hero | Showcase) and Medals | Friends use `1fr | 340px` so columns stack.
2. **Hero Sync + actions** — Account + Friend Profile fold Sync progress into the same hero card as the existing action buttons.
3. **Friends rail polish** — dark-glass card; Friends (n) / Mutual Friends (n); pill rows + chevron; full pad focus ring.
4. **Systems plural** — `ProfileStatsHud` shows System vs Systems by count.
5. **Favorite / Recent** — capped at 3 covers for the narrower rail (5-hub unchanged).
6. **Host Co-Op Guide isolate** — netplay Guide sends NCI `NETPLAY_GAME_WATCH` once (spectate); no `netplay_allow_pausing`. Solo still `PAUSE_TOGGLE`. Pass controller clears spectate latch before F9.
7. **Dogfood floor** — `DOGFOOD_MIN_VERSION = 0.2.112`.

## Build artifacts

```bash
pnpm install
pnpm dist:desktop
```

| File | Role |
|------|------|
| `*-0.2.112-win-x64.exe` | NSIS installer |
| `*-0.2.112-portable.exe` | Sideload |
| `latest.yml` | electron-updater feed |

```bash
# pragma: allowlist secret — artifact names use productName
gh release create v0.2.112 \
  apps/desktop/release/*-0.2.112-win-x64.exe \
  apps/desktop/release/*-0.2.112-win-x64.exe.blockmap \
  apps/desktop/release/latest.yml \
  apps/desktop/release/*-0.2.112-portable.exe \
  --title "v0.2.112" \
  --notes-file docs/release-v0.2.112.md
```

Tag **`v0.2.112`** must match `package.json` version for electron-updater. **Publish** the release (do not leave draft).

## Dogfood

1. Install/update to **0.2.112** (NSIS or in-app update from ≤0.2.111). Prefs / dogfood floor: clients below **0.2.112** are force-updated.
2. Account/Friend Profile: aligned columns; hero Sync; Friends vs Mutual Friends rail chrome.
3. Host Co-Op: Guide spectate isolate (party keeps playing); Resume / Pass controller still work; Solo pause unchanged.
4. Website companion — hard-refresh after Workers deploy.

Companion download (NSIS): see GitHub Release `v0.2.112` assets (`*-win-x64.exe`).
