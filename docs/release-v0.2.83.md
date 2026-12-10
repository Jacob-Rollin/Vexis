# Cutting GitHub Release `v0.2.83`

Desktop version is `0.2.83` in `apps/desktop/package.json`. Auto-update reads **GitHub Releases** (`latest.yml` + NSIS).

**Why 0.2.83:** #307 pad/FG reclaim polish after 0.2.82 — Chromium backgrounding switches, gamepad timestamp change-only dispatch, `app.focus({ steal: true })` on boot/exit reclaim. Keeps soft living-room FS (v0.2.69-class), AOT ~900ms, medals/UI. **No** `setKiosk` / FS rewrite.

## What’s in 0.2.83

1. **Chromium switches** (before ready) — `disable-renderer-backgrounding`, `disable-background-timer-throttling`, `disable-backgrounding-occluded-windows`.
2. **Gamepad** — idle frames gated on `gamepad.timestamp`; Settings Controllers tester stops flooding React every rAF; D-pad hold-repeat preserved.
3. **FG reclaim** — `app.focus({ steal: true })` beside existing Win32 / AOT pulse on boot soft reclaim + hard game-exit reclaim (AOT clear stays ~900ms).
4. **Dogfood floor** — `DOGFOOD_MIN_VERSION = 0.2.83`.
5. **Unchanged** — F11 / living-room-fs-intent, Guide AOT soft-hold, RA borderless for Guide overlay, Game Bar/Steam stealers, medals/UI pages.

## Build artifacts

```bash
pnpm install
pnpm dist:desktop
```

| File | Role |
|------|------|
| `*-0.2.83-win-x64.exe` | NSIS installer |
| `*-0.2.83-portable.exe` | Sideload |
| `latest.yml` | electron-updater feed |

```bash
# pragma: allowlist secret — artifact names use productName
gh release create v0.2.83 \
  apps/desktop/release/*-0.2.83-win-x64.exe \
  apps/desktop/release/*-0.2.83-win-x64.exe.blockmap \
  apps/desktop/release/latest.yml \
  apps/desktop/release/*-0.2.83-portable.exe \
  --title "v0.2.83" \
  --notes-file docs/release-v0.2.83.md
```

Tag **`v0.2.83`** must match `package.json` version for electron-updater. **Publish** the release (do not leave draft).

## Dogfood

1. Install/update to **0.2.83** (NSIS or in-app update from ≤0.2.82).
2. Cold boot living-room FS — pad works without a mouse click after boot / updater Later.
3. Guide Menu soft-hold — no new taskbar flash vs 0.2.82.
4. Close game → shell reclaim — pad alive; AOT still ~900ms class.
5. F11 windowed still sticks.
6. Settings Controllers tester still lights buttons when pressing pads.

Companion download (NSIS): see GitHub Release `v0.2.83` assets (`*-win-x64.exe`).
