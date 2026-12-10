# Cutting GitHub Release `v0.2.84`

Desktop version is `0.2.84` in `apps/desktop/package.json`. Auto-update reads **GitHub Releases** (`latest.yml` + NSIS).

**Why 0.2.84:** #309 dual-mon FG fight + F11 windowed leave + Settings/System taskbar peek after 0.2.83 dogfood. AOT pulse boot+game-exit only; blur yields AOT; `setUserFullscreen` + living-room-fs-intent / `isUserWindowed`. **No** `setKiosk` / sticky FS invent / medals-UI rewrites.

## What’s in 0.2.84

1. **Dual-mon FG** — remove Guide Menu sticky AOT, blur reclaim, focus/show recover storms, soft-path `app.focus({steal})` retry stacks, softHold double restore.
2. **F11** — `setUserFullscreen`: AOT false, leave FS, restoreBounds (else 1280×800 + center), never minimize; soft-ensure honors windowed intent.
3. **Settings/System taskbar** — `holdShellFocus` uses `shouldEnsureLivingRoomFullscreen` (no unconditional `setFullScreen(true)`).
4. **Dogfood floor** — `DOGFOOD_MIN_VERSION = 0.2.84`.
5. **Unchanged** — RA borderless for Guide overlay, Game Bar/Steam stealers, medals/UI pages, no setKiosk.

## Build artifacts

```bash
pnpm install
pnpm dist:desktop
```

| File | Role |
|------|------|
| `*-0.2.84-win-x64.exe` | NSIS installer |
| `*-0.2.84-portable.exe` | Sideload |
| `latest.yml` | electron-updater feed |

```bash
# pragma: allowlist secret — artifact names use productName
gh release create v0.2.84 \
  apps/desktop/release/*-0.2.84-win-x64.exe \
  apps/desktop/release/*-0.2.84-win-x64.exe.blockmap \
  apps/desktop/release/latest.yml \
  apps/desktop/release/*-0.2.84-portable.exe \
  --title "v0.2.84" \
  --notes-file docs/release-v0.2.84.md
```

Tag **`v0.2.84`** must match `package.json` version for electron-updater. **Publish** the release (do not leave draft).

## Dogfood

1. Install/update to **0.2.84** (NSIS or in-app update from ≤0.2.83).
2. Dual-mon: Vexis + second-monitor Cursor — click other app; no FG/taskbar fight. <!-- pragma: allowlist secret -->
3. F11 leave: windowed, not minimized, sticks; F11 back enters FS.
4. Guide → Settings / System: no taskbar peek from FS poke.
5. Close game → one AOT pulse reclaim; pad alive.
6. Cold boot living-room FS still lands.

Companion download (NSIS): see GitHub Release `v0.2.84` assets (`*-win-x64.exe`).
