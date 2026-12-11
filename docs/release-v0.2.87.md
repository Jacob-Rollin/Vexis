# Cutting GitHub Release `v0.2.87`

Desktop version is `0.2.87` in `apps/desktop/package.json`. Auto-update reads **GitHub Releases** (`latest.yml` + NSIS).

**Why 0.2.87:** #315 Friends medal art map + focused Guide/Y zero-Z Menu + Controllers Steam/XboxPcApp cards. Keeps #309 dual-mon / F11 / blur rules. **No** `setKiosk` / Focus Assist / blur reclaim / sticky AOT. koffi XInput rejected (PowerShell GetStateEx poller kept). Leave save-slot latency alone.

## What’s in 0.2.87

1. **Friends medal icons** — never treat achievement id as BadgeName; persist `badgeUrl` through celebrate/RA sync; peek last-good progress for art.
2. **Focused Guide/Y Menu** — zero Electron Z-order (IPC pad wake only); cancel stale drawer focus rAF; gamepad loop reclaim if focus left the drawer.
3. **Controllers** — side-by-side Steam + XboxPcApp status cards; Claim Guide on Xbox card; transparent ControllerTester + centered View+Menu badge.
4. **Dogfood floor** — `DOGFOOD_MIN_VERSION = 0.2.87`.

## Build artifacts

```bash
pnpm install
pnpm dist:desktop
```

| File | Role |
|------|------|
| `*-0.2.87-win-x64.exe` | NSIS installer |
| `*-0.2.87-portable.exe` | Sideload |
| `latest.yml` | electron-updater feed |

```bash
# pragma: allowlist secret — artifact names use productName
gh release create v0.2.87 \
  apps/desktop/release/*-0.2.87-win-x64.exe \
  apps/desktop/release/*-0.2.87-win-x64.exe.blockmap \
  apps/desktop/release/latest.yml \
  apps/desktop/release/*-0.2.87-portable.exe \
  --title "v0.2.87" \
  --notes-file docs/release-v0.2.87.md
```

Tag **`v0.2.87`** must match `package.json` version for electron-updater. **Publish** the release (do not leave draft).

## Dogfood

1. Install/update to **0.2.87** (NSIS or in-app update from ≤0.2.86).
2. Friends → Notifications — medal badge art correct per unlock (not swapped).
3. FS + Firefox + Steam/Xbox quit — rapid Y: no flash, pad live, exclusive FS holds.
4. Guide (= Y focused) — Menu + Select into Settings/Friends keeps pad.
5. Controllers — Xbox + Steam status cards / Claim.
6. Dual-mon alt-tab Cursor on mon 2 — no sticky AOT (#309).

Companion download (NSIS): see GitHub Release `v0.2.87` assets (`*-win-x64.exe`).
