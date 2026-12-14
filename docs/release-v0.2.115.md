# Cutting GitHub Release `v0.2.115`

Desktop version is `0.2.115` in `apps/desktop/package.json`. Auto-update reads **GitHub Releases** (`latest.yml` + NSIS).

**Why 0.2.115:** Batch #376 — Compact Profile/FriendProfile header after 0.2.114 dogfood (full-width Sync between bio and actions; no dead gap above buttons; short Recent covers).

## What’s in 0.2.115

1. **Full-width Sync** — progress bar between bio and action row (not half-width under the identity stack).
2. **Compact left hero** — no `mt-auto` dead black gap above action pills; content packs top.
3. **Recent cover heights first** — Showcase|Recent thumbs `max-height: 6.25rem` so right card matches compact left above Stats HUD.
4. **Upper grid stretch** — chrome bottoms meet; stretch slack (if any) sits below actions, not above.
5. **Own + Friend** — shared `account-gamer-hero` / showcase-rail CSS.
6. **Dogfood floor** — `DOGFOOD_MIN_VERSION = 0.2.115`.

## Build artifacts

```bash
pnpm install
pnpm dist:desktop
```

| File | Role |
|------|------|
| `*-0.2.115-win-x64.exe` | NSIS installer |
| `*-0.2.115-portable.exe` | Sideload |
| `latest.yml` | electron-updater feed |

```bash
# pragma: allowlist secret — artifact names use productName
gh release create v0.2.115 \
  apps/desktop/release/*-0.2.115-win-x64.exe \
  apps/desktop/release/*-0.2.115-win-x64.exe.blockmap \
  apps/desktop/release/latest.yml \
  apps/desktop/release/*-0.2.115-portable.exe \
  --title "v0.2.115" \
  --notes-file docs/release-v0.2.115.md
```

Tag **`v0.2.115`** must match `package.json` version for electron-updater. **Publish** the release (do not leave draft).

## Dogfood

1. Install/update to **0.2.115** (NSIS or in-app update from ≤0.2.114). Prefs / dogfood floor: clients below **0.2.115** are force-updated.
2. Account/Friend Profile: Sync full-width under bio; no dead gap above buttons; shorter Recent covers; bottoms align above Stats HUD.
3. Website companion — hard-refresh after Workers deploy.

Companion download (NSIS): see GitHub Release `v0.2.115` assets (`*-win-x64.exe`).
