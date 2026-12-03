# Cutting GitHub Release `v0.2.45`

Desktop version is `0.2.45` in `apps/desktop/package.json`. Auto-update reads **GitHub Releases** (`latest.yml` + NSIS).

**Why 0.2.45:** Ship #199 Appwrite Free-tier idle DatabasesReads hard-cut (DM Realtime append, longer TTLs, hub invite-only refresh).

## What’s in 0.2.45

1. **Idle read hard-cut (#199)** — DM Realtime appends from payload (no 2×50 re-list); DM/inbox 120s TTL; friends/shelf/medals/trophies TTL 10m; Realtime poll default 120s; notifications focus throttle 10m; own-profile session cache; hub invite-only + 60s session timer.
2. **Dogfood floor** — `DOGFOOD_MIN_VERSION = 0.2.45`.

## Build artifacts

```bash
pnpm install
pnpm dist:desktop
```

| File | Role |
|------|------|
| `Vexis-0.2.45-win-x64.exe` | NSIS installer |
| `Vexis-0.2.45-portable.exe` | Sideload |
| `latest.yml` | electron-updater feed |

```bash
gh release create v0.2.45 \
  apps/desktop/release/Vexis-0.2.45-win-x64.exe \
  apps/desktop/release/Vexis-0.2.45-win-x64.exe.blockmap \
  apps/desktop/release/latest.yml \
  apps/desktop/release/Vexis-0.2.45-portable.exe \
  --title "Vexis v0.2.45" \
  --notes-file docs/release-v0.2.45.md
```

Tag **`v0.2.45`** must match `package.json` version for electron-updater. **Publish** the release (do not leave draft).

## Dogfood

1. **From installed NSIS v0.2.44 (or older):** launch → Update toast (required if below 0.2.45) → install 0.2.45.
2. Prefer NSIS over portable; quit portable if NSIS is installed.
3. Confirm Appwrite dashboard DatabasesReads growth slows after both dogfood PCs update.

Companion download:

`https://github.com/Jacob-Rollin/Vexis/releases/download/v0.2.45/Vexis-0.2.45-win-x64.exe`
