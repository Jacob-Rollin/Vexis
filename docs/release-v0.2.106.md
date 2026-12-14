# Cutting GitHub Release `v0.2.106`

Desktop version is `0.2.106` in `apps/desktop/package.json`. Auto-update reads **GitHub Releases** (`latest.yml` + NSIS).

**Why 0.2.106:** PR #351 — Killer Instinct (and similar) Home heroes no longer stay blank charcoal after #349 soft-reject. Desktop upgrades Named_Titles banner remotes to Worker SGDB heroes, force-replaces soft-rejected disk caches, and paints intentional cover-melt ambient when no wide hero is ready. Soft-reject of tiny Named_Titles as full-bleed heroes stays.

## What’s in 0.2.106

1. **Home / Library** — Soft-reject + SGDB remote → force-replace local banner; soft-reject + title/empty remote → queue scrape.
2. **Scrape gate** — Named_Titles remotes no longer satisfy “has public banner.”
3. **Cover melt** — Intentional micro-cover ambient when no worthy hero (not blank wash / not Named_Titles object-cover).
4. **Dogfood floor** — `DOGFOOD_MIN_VERSION = 0.2.106`.

## Build artifacts

```bash
pnpm install
pnpm dist:desktop
```

| File | Role |
|------|------|
| `*-0.2.106-win-x64.exe` | NSIS installer |
| `*-0.2.106-portable.exe` | Sideload |
| `latest.yml` | electron-updater feed |

```bash
# pragma: allowlist secret — artifact names use productName
gh release create v0.2.106 \
  apps/desktop/release/*-0.2.106-win-x64.exe \
  apps/desktop/release/*-0.2.106-win-x64.exe.blockmap \
  apps/desktop/release/latest.yml \
  apps/desktop/release/*-0.2.106-portable.exe \
  --title "v0.2.106" \
  --notes-file docs/release-v0.2.106.md
```

Tag **`v0.2.106`** must match `package.json` version for electron-updater. **Publish** the release (do not leave draft).

## Dogfood

1. Install/update to **0.2.106** (NSIS or in-app update from ≤0.2.105). Prefs / dogfood floor: clients below **0.2.106** are force-updated.
2. Spot-check: focus Killer Instinct on Home → SGDB hero (or cover melt while scrape lands), never pixelated Named_Titles; Jump Back In covers unchanged.
3. Website companion — hard-refresh after Workers deploy.

Companion download (NSIS): see GitHub Release `v0.2.106` assets (`*-win-x64.exe`).
