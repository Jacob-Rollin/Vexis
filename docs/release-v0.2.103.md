# Cutting GitHub Release `v0.2.103`

Desktop version is `0.2.103` in `apps/desktop/package.json`. Auto-update reads **GitHub Releases** (`latest.yml` + NSIS).

**Why 0.2.103:** PR #345 — library Refresh persist after Advanced Remove (new ROMs appear); Hardcore/Casual Settings toggle + Details pill removed (Play=Hardcore; Quick-Resume / Guide LOAD auto softcore + toast); stronger CoverArtImage melt (80px wash, scale 1.95, deeper drop-shadow). <!-- pragma: allowlist secret -->

## What’s in 0.2.103

1. **Library Refresh** — Always persist merge after scan; exclusions survive scrape heal; intentional empty shelf sticks.
2. **Hardcore UX** — No Settings toggle / Details mode pill. Normal Play Hardcore; save-state load → softcore this session (medals still earn).
3. **Cover melt** — Softer letterbox ghost (smaller wash + larger scale + stronger FG shadow); still no `filter:blur`.
4. **Dogfood floor** — `DOGFOOD_MIN_VERSION = 0.2.103`.

## Build artifacts

```bash
pnpm install
pnpm dist:desktop
```

| File | Role |
|------|------|
| `*-0.2.103-win-x64.exe` | NSIS installer |
| `*-0.2.103-portable.exe` | Sideload |
| `latest.yml` | electron-updater feed |

```bash
# pragma: allowlist secret — artifact names use productName
gh release create v0.2.103 \
  apps/desktop/release/*-0.2.103-win-x64.exe \
  apps/desktop/release/*-0.2.103-win-x64.exe.blockmap \
  apps/desktop/release/latest.yml \
  apps/desktop/release/*-0.2.103-portable.exe \
  --title "v0.2.103" \
  --notes-file docs/release-v0.2.103.md
```

Tag **`v0.2.103`** must match `package.json` version for electron-updater. **Publish** the release (do not leave draft).

## Dogfood

1. Install/update to **0.2.103** (NSIS or in-app update from ≤0.2.102). Prefs / dogfood floor: clients below **0.2.103** are force-updated.
2. Spot-check: Advanced Remove → Refresh; add ROM → Refresh; Quick-Resume softcore toast; cover melt on shelf.
3. Website companion — hard-refresh after Workers deploy.

Companion download (NSIS): see GitHub Release `v0.2.103` assets (`*-win-x64.exe`).
