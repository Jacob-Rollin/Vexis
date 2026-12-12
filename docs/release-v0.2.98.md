# Cutting GitHub Release `v0.2.98`

Desktop version is `0.2.98` in `apps/desktop/package.json`. Auto-update reads **GitHub Releases** (`latest.yml` + NSIS).

**Why 0.2.98:** #336 — restore Home/Library/Details hero banners to the pre-0.2.95 local-banner path (~0.2.94 / v0.2.60). Soft ~56px micro-cover fade applies only on box-art letterbox fills (shared `CoverArtImage`) — freeze-safe, no `filter:blur` dual-decode. Keeps #309 dual-mon / F11 / blur / zero-Z focused Menu.

## What’s in 0.2.98

1. **Banner revert** — Home / Library / Details paint local banners again (no micro-cover / heavy charcoal hero wash).
2. **Tile letterbox soft fill** — ~56px micro-cover stretch + soft upper/lower darken behind `object-contain` covers (Home / Library / Store / Details / Profile / Friend Profile).
3. **Dogfood floor** — `DOGFOOD_MIN_VERSION = 0.2.98`.

## Build artifacts

```bash
pnpm install
pnpm dist:desktop
```

| File | Role |
|------|------|
| `*-0.2.98-win-x64.exe` | NSIS installer |
| `*-0.2.98-portable.exe` | Sideload |
| `latest.yml` | electron-updater feed |

```bash
# pragma: allowlist secret — artifact names use productName
gh release create v0.2.98 \
  apps/desktop/release/*-0.2.98-win-x64.exe \
  apps/desktop/release/*-0.2.98-win-x64.exe.blockmap \
  apps/desktop/release/latest.yml \
  apps/desktop/release/*-0.2.98-portable.exe \
  --title "v0.2.98" \
  --notes-file docs/release-v0.2.98.md
```

Tag **`v0.2.98`** must match `package.json` version for electron-updater. **Publish** the release (do not leave draft).

## Dogfood

1. Install/update to **0.2.98** (NSIS or in-app update from ≤0.2.97).
2. Home / Library / Details — hero banners look like pre-wash (~0.2.94): local banner art, not micro-cover charcoal wash.
3. Jump Back In / Library / Store / Details / Profile tiles with square/wide art — soft letterbox bands (not black voids, not CSS blur).
4. No freeze on pad focus / Back cycles.
5. Guide/FS / dual-mon — no regression vs 0.2.97 / #309.

Companion download (NSIS): see GitHub Release `v0.2.98` assets (`*-win-x64.exe`).
