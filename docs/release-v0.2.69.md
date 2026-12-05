# Cutting GitHub Release `v0.2.69`

Desktop version is `0.2.69` in `apps/desktop/package.json`. Auto-update reads **GitHub Releases** (`latest.yml` + NSIS).

**Why 0.2.69:** #267 — Home/Library tile letterbox, friend medal game badges, medal grid ~3-wide, Guide-from-Home taskbar flash harden.

## What’s in 0.2.69

1. **Home / Library tile covers** — `object-fit: cover` + `object-position: top center` so wide box art no longer leaves a charcoal letterbox at the top of Jump Back In / Library cards.
2. **Friend Medals → GAMES badges** — always load viewer trophies for `game_id` fallback; peer shelf sets `ra_game_id`; shared `buildMedalGameBadgeMaps` + local RA peek (no Worker soft-fill).
3. **Medal grid width** — keep ~3 wider cards so game badge titles (e.g. Mighty Morphin…) truncate less.
4. **Guide taskbar flash** — soft-hold before stealer dismiss; sticky always-on-top while Guide Menu is open; `guide:shell-menu` sync from renderer.
5. **Dogfood floor** — `DOGFOOD_MIN_VERSION = 0.2.69`.

## Build artifacts

```bash
pnpm install
pnpm dist:desktop
```

| File | Role |
|------|------|
| `*-0.2.69-win-x64.exe` | NSIS installer |
| `*-0.2.69-portable.exe` | Sideload |
| `latest.yml` | electron-updater feed |

```bash
# pragma: allowlist secret — artifact names use productName
gh release create v0.2.69 \
  apps/desktop/release/Vexis-0.2.69-win-x64.exe \  # pragma: allowlist secret
  apps/desktop/release/Vexis-0.2.69-win-x64.exe.blockmap \  # pragma: allowlist secret
  apps/desktop/release/latest.yml \
  apps/desktop/release/Vexis-0.2.69-portable.exe \  # pragma: allowlist secret
  --title "v0.2.69" \
  --notes-file docs/release-v0.2.69.md
```

Tag **`v0.2.69`** must match `package.json` version for electron-updater. **Publish** the release (do not leave draft).

## Dogfood

1. Prefer NSIS: install the `0.2.69` win-x64 exe, or update from 0.2.68 via System → About / launch modal.
2. Home Jump Back In / Library: covers flush to top of card.
3. Friend + own Profile Medals → GAMES: game badge visible; ~3 cards/row.
4. Guide from Home fullscreen: no Windows taskbar flash; pad navigates Menu.

Companion download (NSIS):

https://github.com/Jacob-Rollin/Vexis/releases/download/v0.2.69/Vexis-0.2.69-win-x64.exe  # pragma: allowlist secret
