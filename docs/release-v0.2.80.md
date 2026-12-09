# Cutting GitHub Release `v0.2.80`

Desktop version is `0.2.80` in `apps/desktop/package.json`. Auto-update reads **GitHub Releases** (`latest.yml` + NSIS).

**Why 0.2.80:** #300 restores the 86d04e8 dogfood path that #298 / 0.2.79 rolled back when it blind-restored #291 — F11 sticky windowed, Home banner far-right flush, Guide-open FS poke, Play→RA launch reclaim.

**Baseline check (Jacob):** audited commits for **0.2.3–0.2.5** (`11d3d50` / `345fe60` / `5930b43` — those versions were never tagged/published). F11 then was a bare toggle with no sticky reassert; #300’s `livingRoomFsUserWindowed` recreates that exit-and-stay behavior under modern Guide poke. Photo banners did not exist yet (0.2.5 used full-bleed cover CSS bg). No further 0.2.3–0.2.5 code restore beyond #300.

## What’s in 0.2.80

1. **F11 / Living Room** — sticky `livingRoomFsUserWindowed` + `applyIntentionalFullscreenToggle` so F11 exits to a normal window and stays windowed (0.2.5 bare-toggle intent; no sticky poke re-enter).
2. **Home banner** — `.home-console-art--photo` far-right flush (`width: calc(100% - 22%)`, `object-position: right 22%`, Library-scale height) — #291 `width:auto` left charcoal on MK64.
3. **Guide taskbar** — Guide *open* poke + soft `ensure` on claimShell (coalesced burst) so Y Guide → Settings covers Windows taskbar.
4. **Play → RetroArch** — `releaseLivingRoomFsHold` before spawn + gate bursts while RA runs so Close-game reclaim cannot steal the display (stuck on detail / black cores).
5. **Dogfood floor** — `DOGFOOD_MIN_VERSION = 0.2.80`.

## Build artifacts

```bash
pnpm install
pnpm dist:desktop
```

| File | Role |
|------|------|
| `*-0.2.80-win-x64.exe` | NSIS installer |
| `*-0.2.80-portable.exe` | Sideload |
| `latest.yml` | electron-updater feed |

```bash
# pragma: allowlist secret — artifact names use productName
gh release create v0.2.80 \
  apps/desktop/release/*-0.2.80-win-x64.exe \
  apps/desktop/release/*-0.2.80-win-x64.exe.blockmap \
  apps/desktop/release/latest.yml \
  apps/desktop/release/*-0.2.80-portable.exe \
  --title "v0.2.80" \
  --notes-file docs/release-v0.2.80.md
```

Tag **`v0.2.80`** must match `package.json` version for electron-updater. **Publish** the release (do not leave draft).

## Dogfood

1. Prefer NSIS: install the `0.2.80` win-x64 exe, or update from 0.2.79 via System → About / launch modal.
2. F11 → normal window and **stays** windowed; F11 again re-enters FS.
3. Y Guide → Settings: no Windows taskbar under shell.
4. Home MK64 hero flush far-right (no charcoal strip).
5. Play Crash / MK64: RetroArch starts (not stuck on detail); quit→Play still paints.

Companion download (NSIS): see GitHub Release `v0.2.80` assets (`*-win-x64.exe`).
