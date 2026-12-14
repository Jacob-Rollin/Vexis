# Cutting GitHub Release `v0.2.111`

Desktop version is `0.2.111` in `apps/desktop/package.json`. Auto-update reads **GitHub Releases** (`latest.yml` + NSIS).

**Why 0.2.111:** Batch #368 — strip-only Concept C Profile HUD, frame picker unclip, Create Party Host Co-Op covers, Friends/Profile B-back, Cartridge Blow notify, Guide Host Co-Op pause + second-monitor FG yield, Medals Friends rail (web + desktop).

## What’s in 0.2.111

1. **Profile HUD strip-only** — Concept C 5-stat strip; Expand Player Breakdown removed.
2. **Frame Color/Effect pickers** — full avatar + ring/glow visible in Edit Profile lists.
3. **Create Party covers** — Host Co-Op game rows show library cover art.
4. **Friends/Profile B-back** — stack-dismiss / stay at root (no jump to Home).
5. **Cartridge Blow notify** — unlock toast/inbox during play (RGU-487).
6. **Guide overlay dogfood** — Host Co-Op pause-hold; yield FG to intentional second-monitor apps.
7. **Medals Friends rail** — 2-col medals + ~290px Convex friends sidebar (web Medals tab + desktop Account/Friend Profile).
8. **Dogfood floor** — `DOGFOOD_MIN_VERSION = 0.2.111`.

## Build artifacts

```bash
pnpm install
pnpm dist:desktop
```

| File | Role |
|------|------|
| `*-0.2.111-win-x64.exe` | NSIS installer |
| `*-0.2.111-portable.exe` | Sideload |
| `latest.yml` | electron-updater feed |

```bash
# pragma: allowlist secret — artifact names use productName
gh release create v0.2.111 \
  apps/desktop/release/*-0.2.111-win-x64.exe \
  apps/desktop/release/*-0.2.111-win-x64.exe.blockmap \
  apps/desktop/release/latest.yml \
  apps/desktop/release/*-0.2.111-portable.exe \
  --title "v0.2.111" \
  --notes-file docs/release-v0.2.111.md
```

Tag **`v0.2.111`** must match `package.json` version for electron-updater. **Publish** the release (do not leave draft).

## Dogfood

1. Install/update to **0.2.111** (NSIS or in-app update from ≤0.2.110). Prefs / dogfood floor: clients below **0.2.111** are force-updated.
2. Profile: strip-only HUD; Medals tab/rail shows friends; frame pickers unclipped.
3. Friends: party covers; B stays in-page; Cartridge Blow notify path.
4. Guide: Host Co-Op pad isolation; second-monitor typing keeps FG.
5. Website companion — hard-refresh after Workers deploy.

Companion download (NSIS): see GitHub Release `v0.2.111` assets (`*-win-x64.exe`).
