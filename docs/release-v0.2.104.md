# Cutting GitHub Release `v0.2.104`

Desktop version is `0.2.104` in `apps/desktop/package.json`. Auto-update reads **GitHub Releases** (`latest.yml` + NSIS).

**Why 0.2.104:** PR #347 — library title ignores junk parents (RetroArch `downloads/` → Killer Instinct); Guide close restores RetroArch HWND focus + `pause_nonactive=false` so play resumes without a mouse click. <!-- pragma: allowlist secret -->

## What’s in 0.2.104

1. **Library titles** — Ignore `downloads` / `tmp` / `extracted` (and similar) parent folders; prefer cleaned filename / catalog; heal junk titles on load.
2. **Guide close** — Session `pause_nonactive = false`; HWND focus restore on overlay close; hardened NCI unpause.
3. **Dogfood floor** — `DOGFOOD_MIN_VERSION = 0.2.104`.

## Build artifacts

```bash
pnpm install
pnpm dist:desktop
```

| File | Role |
|------|------|
| `*-0.2.104-win-x64.exe` | NSIS installer |
| `*-0.2.104-portable.exe` | Sideload |
| `latest.yml` | electron-updater feed |

```bash
# pragma: allowlist secret — artifact names use productName
gh release create v0.2.104 \
  apps/desktop/release/*-0.2.104-win-x64.exe \
  apps/desktop/release/*-0.2.104-win-x64.exe.blockmap \
  apps/desktop/release/latest.yml \
  apps/desktop/release/*-0.2.104-portable.exe \
  --title "v0.2.104" \
  --notes-file docs/release-v0.2.104.md
```

Tag **`v0.2.104`** must match `package.json` version for electron-updater. **Publish** the release (do not leave draft).

## Dogfood

1. Install/update to **0.2.104** (NSIS or in-app update from ≤0.2.103). Prefs / dogfood floor: clients below **0.2.104** are force-updated.
2. Spot-check: ROM under `downloads/` → title not “downloads”; Guide open/close on KI → playing without mouse click.
3. Website companion — hard-refresh after Workers deploy.

Companion download (NSIS): see GitHub Release `v0.2.104` assets (`*-win-x64.exe`).
