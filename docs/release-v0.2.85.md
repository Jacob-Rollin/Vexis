# Cutting GitHub Release `v0.2.85`

Desktop version is `0.2.85` in `apps/desktop/package.json`. Auto-update reads **GitHub Releases** (`latest.yml` + NSIS).

**Why 0.2.85:** #311 Guide ownership / Steam taskbar dogfood + Y focused-shell Menu guard + medal toast-only mid-play + Friends Notifications medal icons + hide Start Voice. Keeps #309 dual-mon / F11 / blur rules. **No** `setKiosk` / Focus Assist / blur reclaim / sticky AOT / DualSense Raw Input. Leave save-slot latency alone.

## What’s in 0.2.85

1. **Focused shell guard** — when shell already owns focus and no game is running, Y/Guide left Menu is React-only (no stealer dismiss / show / FS poke).
2. **Stolen-focus path** — stronger Steam dismiss + Guide-scoped blur fight (≤1.5s, Steam-gated one-shot AOT). No general blur reclaim (#309).
3. **Controllers** — Game Bar hook status + TTL-cached Steam conflict tip (`system:get-guide-conflicts`).
4. **Medal toast-only** — mid-play peek is non-focusable `showInactive` + toast IPC; no Guide chrome / RA pause / OS Notification FG steal.
5. **Friends Notifications** — persist `iconName`/`badgeUrl`; always render `MedalBadge` (no `???`).
6. **Hide Start Voice** — chat header keeps Invite + View Profile until voice is ready.
7. **Dogfood floor** — `DOGFOOD_MIN_VERSION = 0.2.85`.

## Build artifacts

```bash
pnpm install
pnpm dist:desktop
```

| File | Role |
|------|------|
| `*-0.2.85-win-x64.exe` | NSIS installer |
| `*-0.2.85-portable.exe` | Sideload |
| `latest.yml` | electron-updater feed |

```bash
# pragma: allowlist secret — artifact names use productName
gh release create v0.2.85 \
  apps/desktop/release/*-0.2.85-win-x64.exe \
  apps/desktop/release/*-0.2.85-win-x64.exe.blockmap \
  apps/desktop/release/latest.yml \
  apps/desktop/release/*-0.2.85-portable.exe \
  --title "v0.2.85" \
  --notes-file docs/release-v0.2.85.md
```

Tag **`v0.2.85`** must match `package.json` version for electron-updater. **Publish** the release (do not leave draft).

## Dogfood

1. Install/update to **0.2.85** (NSIS or in-app update from ≤0.2.84).
2. Living-room FS; Steam in tray; Firefox on other mon — **Y** / focused **Guide** Menu: no taskbar / Firefox peek.
3. Dual-mon alt-tab / Cursor on mon 2 — no sticky AOT fight (#309).
4. Earn a medal mid-play — toast only; game keeps running.
5. Friends → Notifications — medal icons (not `???`); chat header Invite + View Profile only.
6. If Steam still eats Guide: Controllers amber tip → disable **Guide button focuses Steam** in Steam Controller settings.

Companion download (NSIS): see GitHub Release `v0.2.85` assets (`*-win-x64.exe`).
