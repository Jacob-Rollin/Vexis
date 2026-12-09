# Cutting GitHub Release `v0.2.78`

Desktop version is `0.2.78` in `apps/desktop/package.json`. Auto-update reads **GitHub Releases** (`latest.yml` + NSIS).

**Why 0.2.78:** Restore exclusive living-room fullscreen so the Windows taskbar stays covered on boot, match Home banners to Library, sync desktop medal unlocks to Convex, strip RetroArch display presets that broke quit→relaunch, and retire never-shipped DJ Mode from the medals catalog.

## What’s in 0.2.78

1. **Living-room FS poke** — `reassertLivingRoomFullscreen` forces `setFullScreen(true)` even when Electron reports already-fullscreen (Windows taskbar regression from #293 soft-ensure). Coalesced burst hold kept — no reassert storms.
2. **Home banner parity** — photographic hero uses Library-style full-bleed crop (`left: 22%`, `min(72vh, 40rem)`, center object-position) instead of a far-right floating tile.
3. **Medals desktop→Convex backfill** — one-shot local system unlocks (`First Light`, `Pad Pilot`, `Core Linked`, `Signal Sent`, `Living Room`, …) award into Convex `user_medals`; Account paints from `listMine` when authenticated. Free-tier safe (no polling / heal storms).
4. **Display presets removed** — Settings + Guide Display shader/aspect choosers gone; session appendconfig no longer injects `displayPresetBody` (fixes RA black screen after quit→relaunch).
5. **PS1 BYO BIOS note** — Emulator settings hint that PlayStation needs a user-provided BIOS in RetroArch’s system folder (no files/links).
6. **DJ Mode retired** — `sys_dj_mode` hidden from active catalog / award paths; Living Room fullscreen medal stays.
7. **Dogfood floor** — `DOGFOOD_MIN_VERSION = 0.2.78`.

## Build artifacts

```bash
pnpm install
pnpm dist:desktop
```

| File | Role |
|------|------|
| `*-0.2.78-win-x64.exe` | NSIS installer |
| `*-0.2.78-portable.exe` | Sideload |
| `latest.yml` | electron-updater feed |

```bash
# pragma: allowlist secret — artifact names use productName
gh release create v0.2.78 \
  apps/desktop/release/*-0.2.78-win-x64.exe \
  apps/desktop/release/*-0.2.78-win-x64.exe.blockmap \
  apps/desktop/release/latest.yml \
  apps/desktop/release/*-0.2.78-portable.exe \
  --title "v0.2.78" \
  --notes-file docs/release-v0.2.78.md
```

Tag **`v0.2.78`** must match `package.json` version for electron-updater. **Publish** the release (do not leave draft).

## Dogfood

1. Prefer NSIS: install the `0.2.78` win-x64 exe, or update from 0.2.77 via System → About / launch modal.
2. Living-room FS: boot + Guide close + game exit leave no Windows taskbar over Home.
3. Home featured banner matches Library (large background hero, not a small right tile).
4. After sign-in, desktop Account Medals match website Profile for system unlocks already earned locally (one-shot cloud backfill).
5. Launch → quit → relaunch a game: RetroArch shows the game again (no black screen from display presets).
6. DJ Mode no longer appears as a locked catalog medal.

Companion download (NSIS): see GitHub Release `v0.2.78` assets (`*-win-x64.exe`).
