# Cutting GitHub Release `v0.2.76`

Desktop version is `0.2.76` in `apps/desktop/package.json`. Auto-update reads **GitHub Releases** (`latest.yml` + NSIS).

**Why 0.2.76:** Ship main through #291 — CRT BootSplash restore, Home/Library banner crop restore, sticky exclusive fullscreen, bounty pin filter, Iron Calendar streak backfill.

## What’s in 0.2.76

1. **BootSplash** — restored known-good CRT classnames (Anim D settle + hum/chime); hold commit had broken CSS matching.
2. **Home + Library banners** — restored pre-#289 top/far-right crop with left/down fade.
3. **Sticky fullscreen** — living-room `setFullScreen` hold so Guide Select / taskbar focus can’t leave windowed chrome; leave-FS auto re-enters; hung white + busy cursor gets F11-style FS kick then reload.
4. **Showcase picker** — filters `bounty-*` pins from Edit Profile.
5. **Iron Calendar** — streak backfill re-runs when `play_streak_days` hydrates; `awardMedal` ensures `sys_streak_3` catalog rows.
6. **Dogfood floor** — `DOGFOOD_MIN_VERSION = 0.2.76`.

## Build artifacts

```bash
pnpm install
pnpm dist:desktop
```

| File | Role |
|------|------|
| `*-0.2.76-win-x64.exe` | NSIS installer |
| `*-0.2.76-portable.exe` | Sideload |
| `latest.yml` | electron-updater feed |

```bash
# pragma: allowlist secret — artifact names use productName
gh release create v0.2.76 \
  apps/desktop/release/*-0.2.76-win-x64.exe \
  apps/desktop/release/*-0.2.76-win-x64.exe.blockmap \
  apps/desktop/release/latest.yml \
  apps/desktop/release/*-0.2.76-portable.exe \
  --title "v0.2.76" \
  --notes-file docs/release-v0.2.76.md
```

Tag **`v0.2.76`** must match `package.json` version for electron-updater. **Publish** the release (do not leave draft).

## Dogfood

1. Prefer NSIS: install the `0.2.76` win-x64 exe, or update from 0.2.75 via System → About / launch modal.
2. Boot → centered brand CRT settle (Anim D) before Who’s Playing.
3. Home/Library featured banner art sits top-right with left/down fade.
4. Fullscreen living-room: Guide Select / taskbar focus keeps exclusive FS (taskbar should not stick as windowed chrome).
5. Play streak ≥3 → Iron Calendar unlocks without replaying days; bounty pins stay out of Edit Profile showcase picker.

Companion download (NSIS): see GitHub Release `v0.2.76` assets (`*-win-x64.exe`).
