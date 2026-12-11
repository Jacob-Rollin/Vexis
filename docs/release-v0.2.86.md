# Cutting GitHub Release `v0.2.86`

Desktop version is `0.2.86` in `apps/desktop/package.json`. Auto-update reads **GitHub Releases** (`latest.yml` + NSIS).

**Why 0.2.86:** #313 Guide/Y pad trap + View+Menu zero Z-order — quiet pad nudge on focused Menu, drawer auto-focus, Friends B-stack Chat→Friends→Main→Close, Controllers Steam tip (prefer Y / View+Menu). Keeps #309 dual-mon / F11 / blur rules. **No** `setKiosk` / Focus Assist / blur reclaim / sticky AOT. Leave save-slot latency alone.

## What’s in 0.2.86

1. **Guide drawer trap / auto-focus** — `drawerFocusIndex=0` + rAF focus on open/land change; pad trapped while Menu open.
2. **Quiet pad nudge** — focused `setShellGuideMenuHold` wakes Chromium Gamepad + soft-seals living-room FS without show/stealer storms.
3. **View+Menu = Y** — Select+Start pure React DOM (no `notifyPressed`); focused shell zero window Z-order.
4. **B stack** — Guide → Friends: Chat → Friends → Main → Close with parent focus restore.
5. **Controllers** — Steam amber tip: OFF “Guide button focuses Steam”; prefer Y or View+Menu.
6. **`skipElectronShow`** when already exclusive FS on soft FG reclaim.
7. **Dogfood floor** — `DOGFOOD_MIN_VERSION = 0.2.86`.

## Build artifacts

```bash
pnpm install
pnpm dist:desktop
```

| File | Role |
|------|------|
| `*-0.2.86-win-x64.exe` | NSIS installer |
| `*-0.2.86-portable.exe` | Sideload |
| `latest.yml` | electron-updater feed |

```bash
# pragma: allowlist secret — artifact names use productName
gh release create v0.2.86 \
  apps/desktop/release/*-0.2.86-win-x64.exe \
  apps/desktop/release/*-0.2.86-win-x64.exe.blockmap \
  apps/desktop/release/latest.yml \
  apps/desktop/release/*-0.2.86-portable.exe \
  --title "v0.2.86" \
  --notes-file docs/release-v0.2.86.md
```

Tag **`v0.2.86`** must match `package.json` version for electron-updater. **Publish** the release (do not leave draft).

## Dogfood

1. Install/update to **0.2.86** (NSIS or in-app update from ≤0.2.85).
2. Living-room FS; Steam in tray; Firefox on other mon — **Y** / **View+Menu** Menu: pad works; no taskbar / Firefox peek.
3. **Guide** — Select into Settings/Friends/System; pad lives; taskbar stays hidden.
4. Guide → Friends: B backs Chat→Friends→Main→Close.
5. Dual-mon alt-tab / Cursor on mon 2 — no sticky AOT fight (#309).
6. Controllers shows Steam tip when `steam.exe` is running.

Companion download (NSIS): see GitHub Release `v0.2.86` assets (`*-win-x64.exe`).
