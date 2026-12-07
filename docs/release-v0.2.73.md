# Cutting GitHub Release `v0.2.73`

Desktop version is `0.2.73` in `apps/desktop/package.json`. Auto-update reads **GitHub Releases** (`latest.yml` + NSIS).

**Why 0.2.73:** Attract Mode + medal toast hierarchy + local per-game playtime + boot hold (#276).

## What’s in 0.2.73

1. **Attract Mode (Home only)** — ~3 min idle overlay with local covers, glass clock, last-played pill + hours, pulsing resume CTA.
2. **Medal toast** — `MEDAL UNLOCKED` / large `+N VX` / muted title; overlay icon parity.
3. **Local per-game playtime** — session-end map on stable content/RA/library keys; Attract + Game Details only (no Convex hours writes).
4. **Boot polish** — post-settle hold + PNG/WAV prefetch during mute gate.
5. **Dogfood floor** — `DOGFOOD_MIN_VERSION = 0.2.73`.

## Build artifacts

```bash
pnpm install
pnpm dist:desktop
```

| File | Role |
|------|------|
| `*-0.2.73-win-x64.exe` | NSIS installer |
| `*-0.2.73-portable.exe` | Sideload |
| `latest.yml` | electron-updater feed |

```bash
# pragma: allowlist secret — artifact names use productName
gh release create v0.2.73 \
  apps/desktop/release/*-0.2.73-win-x64.exe \
  apps/desktop/release/*-0.2.73-win-x64.exe.blockmap \
  apps/desktop/release/latest.yml \
  apps/desktop/release/*-0.2.73-portable.exe \
  --title "v0.2.73" \
  --notes-file docs/release-v0.2.73.md
```

Tag **`v0.2.73`** must match `package.json` version for electron-updater. **Publish** the release (do not leave draft).

## Dogfood

1. Prefer NSIS: install the `0.2.73` win-x64 exe, or update from 0.2.72 via System → About / launch modal.
2. Idle on Home ~3 min → Attract; any button dismisses without Resume.
3. Play → Close → Attract pill / Game Details show local hours.

Companion download (NSIS): see GitHub Release `v0.2.73` assets (`*-win-x64.exe`).
