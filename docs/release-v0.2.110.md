# Cutting GitHub Release `v0.2.110`

Desktop version is `0.2.110` in `apps/desktop/package.json`. Auto-update reads **GitHub Releases** (`latest.yml` + NSIS).

**Why 0.2.110:** Batch #361–#366 — Guide overlay pad/focus, Create Party → Host Co-Op, Edit Profile Select pickers, friend medal game badges, Concept C profile stats HUD, and four easter-egg system medals (Cartridge Blow, Memory Card Full, Window Shopper, Friday Night Couch). Convex `medals:seedCatalog` run with deploy so new `SYSTEM_MEDALS_SEED` rows are live.

## What’s in 0.2.110

1. **Guide overlay pad/focus (#361)** — Pause-hold while Guide open; yield FG to intentional second-monitor apps.
2. **Create Party (#362)** — Friends → Create Party picks allowlisted game → Host Co-Op.
3. **Edit Profile Select pickers (#363)** — Signature / Favorite / Frame Color / Effect use Select→list (None first).
4. **Friend medal game badges (#364)** — Friend Profile GAMES chips match own Profile (RA heal + Worker soft-fill).
5. **Profile stats HUD Concept C (#365)** — Quiet Played/Medals%/Games/System/Favorite strip + Expand Player Breakdown.
6. **Easter-egg medals (#366)** — Cartridge Blow, Memory Card Full, Window Shopper, Friday Night Couch (+ Convex seed).
7. **Dogfood floor** — `DOGFOOD_MIN_VERSION = 0.2.110`.

## Build artifacts

```bash
pnpm install
pnpm dist:desktop
```

| File | Role |
|------|------|
| `*-0.2.110-win-x64.exe` | NSIS installer |
| `*-0.2.110-portable.exe` | Sideload |
| `latest.yml` | electron-updater feed |

```bash
# pragma: allowlist secret — artifact names use productName
gh release create v0.2.110 \
  apps/desktop/release/*-0.2.110-win-x64.exe \
  apps/desktop/release/*-0.2.110-win-x64.exe.blockmap \
  apps/desktop/release/latest.yml \
  apps/desktop/release/*-0.2.110-portable.exe \
  --title "v0.2.110" \
  --notes-file docs/release-v0.2.110.md
```

Tag **`v0.2.110`** must match `package.json` version for electron-updater. **Publish** the release (do not leave draft).

## Dogfood

1. Install/update to **0.2.110** (NSIS or in-app update from ≤0.2.109). Prefs / dogfood floor: clients below **0.2.110** are force-updated.
2. Guide on Play/Host Co-Op: pad stays on overlay; second-monitor Cursor does not snap FG back.
3. Friends → Create Party → pick game → Host Co-Op.
4. Edit Profile: Signature/Favorite/Frame Select→list.
5. Friend Profile → Medals → GAMES chips show cover/title.
6. Profile Concept C HUD + Expand breakdown.
7. Easter eggs: 3× relaunch/2min; fill 3 save slots; Store tabs + 3 previews; Co-Op Fri/Sat ≥19:00 local.
8. Website companion — hard-refresh after Workers deploy.

Companion download (NSIS): see GitHub Release `v0.2.110` assets (`*-win-x64.exe`).
