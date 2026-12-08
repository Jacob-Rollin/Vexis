# Cutting GitHub Release `v0.2.77`

Desktop version is `0.2.77` in `apps/desktop/package.json`. Auto-update reads **GitHub Releases** (`latest.yml` + NSIS).

**Why 0.2.77:** Restore pre-Discord living-room fullscreen feel (no taskbar pop / laggy A / controller drop), remove Discord Rich Presence, fix Home/Library far-right banners, and stop cold local streak 1 from overwriting cloud 5.

## What’s in 0.2.77

1. **Discord Rich Presence removed** — `@xhayper/discord-rpc`, IPC, settings toggle, and shell presence wiring (Jacob-authorized; suspected interference with other apps / pad lag).
2. **Living-room FS** — keep sticky exclusive fullscreen + white/busy-cursor recover; coalesce hold bursts; soft focus path no longer stacks `reassertLivingRoomFullscreen` inside every `claimShellFocusForPad` retry (0.2.76 lag / slow-A / pad-drop root).
3. **Home + Library banners** — top + far-right photographic crop with left/down fade (`object-position: right top` + explicit width; `<img>` cannot stretch via left+right alone).
4. **Streak race** — reconcile localStorage with Convex before bump; never push/flash local 1 over cloud 5; server `updateMine` takes `Math.max` with existing `play_streak_days`.
5. **Medal list parity** — desktop Account matches web ProfileView catalog/unlock SoT; exclude `bounty-*` both sides.
6. **Dogfood floor** — `DOGFOOD_MIN_VERSION = 0.2.77`.

## Build artifacts

```bash
pnpm install
pnpm dist:desktop
```

| File | Role |
|------|------|
| `*-0.2.77-win-x64.exe` | NSIS installer |
| `*-0.2.77-portable.exe` | Sideload |
| `latest.yml` | electron-updater feed |

```bash
# pragma: allowlist secret — artifact names use productName
gh release create v0.2.77 \
  apps/desktop/release/*-0.2.77-win-x64.exe \
  apps/desktop/release/*-0.2.77-win-x64.exe.blockmap \
  apps/desktop/release/latest.yml \
  apps/desktop/release/*-0.2.77-portable.exe \
  --title "v0.2.77" \
  --notes-file docs/release-v0.2.77.md
```

Tag **`v0.2.77`** must match `package.json` version for electron-updater. **Publish** the release (do not leave draft).

## Dogfood

1. Prefer NSIS: install the `0.2.77` win-x64 exe, or update from 0.2.76 via System → About / launch modal.
2. Living-room FS: menus feel snappy; Guide Select / taskbar should not leave windowed chrome or sticky taskbar.
3. Home/Library featured banner sits top-right with left/down fade (not left-pinned).
4. Play streak chrome matches website after cold boot (no flash/persist of 1 over cloud 5); Iron Calendar stays unlocked when streak ≥ 3.
5. Account Medals unlocked/locked match website Profile (no bounty rows).

Companion download (NSIS): see GitHub Release `v0.2.77` assets (`*-win-x64.exe`).
