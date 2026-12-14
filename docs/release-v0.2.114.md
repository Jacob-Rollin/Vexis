# Cutting GitHub Release `v0.2.114`

Desktop version is `0.2.114` in `apps/desktop/package.json`. Auto-update reads **GitHub Releases** (`latest.yml` + NSIS).

**Why 0.2.114:** Batch #374 — Profile layout polish after 0.2.113 dogfood (420px rails, combined Showcase|Recent, mock gamer stack, Friends not Mutual, focus ring, covers).

## What’s in 0.2.114

1. **Shared 420px right track** — upper hub + Medals|Friends flush (wide 96rem shell kept).
2. **Combined Showcase + Recent** — one right-rail card with two section titles; height-matched to gamer hero.
3. **Mock gamer stack** — name + streak → Sync + VX/next → progress bar → signature → bio; action pills `mt-auto`.
4. **Friend Friends rail** — peer’s Friends (not Mutual) so viewer can appear; empty Users icon + “No friends yet.”
5. **Friends focus ring** — inset purple ring + list padding (no left clip vs `overflow: auto`).
6. **Recent covers** — ShelfCoverArt / letterbox contain; SNES inset (no `blur-2xl`).
7. **Web parity** — medals Friends rail + 420px + inset hover/focus.
8. **Dogfood floor** — `DOGFOOD_MIN_VERSION = 0.2.114`.

## Build artifacts

```bash
pnpm install
pnpm dist:desktop
```

| File | Role |
|------|------|
| `*-0.2.114-win-x64.exe` | NSIS installer |
| `*-0.2.114-portable.exe` | Sideload |
| `latest.yml` | electron-updater feed |

```bash
# pragma: allowlist secret — artifact names use productName
gh release create v0.2.114 \
  apps/desktop/release/*-0.2.114-win-x64.exe \
  apps/desktop/release/*-0.2.114-win-x64.exe.blockmap \
  apps/desktop/release/latest.yml \
  apps/desktop/release/*-0.2.114-portable.exe \
  --title "v0.2.114" \
  --notes-file docs/release-v0.2.114.md
```

Tag **`v0.2.114`** must match `package.json` version for electron-updater. **Publish** the release (do not leave draft).

## Dogfood

1. Install/update to **0.2.114** (NSIS or in-app update from ≤0.2.113). Prefs / dogfood floor: clients below **0.2.114** are force-updated.
2. Account/Friend Profile: 420px rails flush; Showcase+Recent one card; mock identity order; Friend Friends shows you; focus ring unclipped; covers not edge-clipped.
3. Website companion — hard-refresh after Workers deploy.

Companion download (NSIS): see GitHub Release `v0.2.114` assets (`*-win-x64.exe`).
