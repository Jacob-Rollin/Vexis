# Cutting GitHub Release `v0.1.0`

> Superseded by [`release-v0.2.0.md`](./release-v0.2.0.md) for current dogfood.

Desktop version was `0.1.0` in `apps/desktop/package.json`. Auto-update reads **GitHub Releases** (`latest.yml` + NSIS).

**Release:** https://github.com/Jacob-Rollin/vexis/releases/tag/v0.1.0  
**Installer:** `Vexis-0.1.0-win-x64.exe`  
**Direct download:** https://github.com/Jacob-Rollin/vexis/releases/latest/download/Vexis-0.1.0-win-x64.exe

## Build artifacts

On **Windows** (preferred) or Linux with Wine:

```bash
pnpm install
pnpm dist:desktop
```

Outputs under `apps/desktop/release/`:

| File | Role |
|------|------|
| `Vexis-0.1.0-win-x64.exe` | NSIS installer — **use this** for dogfood + auto-update |
| `Vexis-0.1.0-portable.exe` | Sideload only (no updater path) |
| `latest.yml` | electron-updater feed |
| `*.blockmap` | differential updates |

`electron-builder` publish + `electron-updater` feed: `Jacob-Rollin/vexis`. Icons: locked Vexis purple mark (`apps/desktop/build/icon.ico`).

## Create / refresh the Release

```bash
gh release create v0.1.0 \
  apps/desktop/release/Vexis-0.1.0-win-x64.exe \
  apps/desktop/release/Vexis-0.1.0-win-x64.exe.blockmap \
  apps/desktop/release/latest.yml \
  --title "Vexis v0.1.0" \
  --notes "First Windows dogfood build (NSIS). BYO files only — no ROMs/BIOS bundled."
```

Or GitHub UI: tag **`v0.1.0`** → upload NSIS + `latest.yml` + blockmap.

## Jacob install steps (Windows)

1. Open https://github.com/Jacob-Rollin/vexis/releases/tag/v0.1.0 (or the site **Download Windows** CTA).
2. Download **`Vexis-0.1.0-win-x64.exe`** (NSIS — not the portable).
3. Run the installer (unsigned → SmartScreen “More info” → Run anyway is expected for dogfood).
4. Launch **Vexis** from the Start Menu / desktop shortcut.
5. Sign in with Appwrite Email/Password (enable Auth + Web platforms first — see store `docs/vexis-first-test.md`).
6. Later updates: packaged builds quiet-check this Releases feed; use **Update** when prompted.

Repo is **public** — updater reads Releases anonymously. Do **not** bake a GitHub PAT into the client.

## Website CTA

Companion web (`apps/web`) **Download Windows** links to:

`https://github.com/Jacob-Rollin/vexis/releases/latest/download/Vexis-0.1.0-win-x64.exe`

Cloudflare must publish `apps/web/out` (see `docs/cloudflare-pages.md`) so that CTA is live.

## CI later (optional)

A `windows-latest` workflow can run `pnpm dist:desktop` and upload release assets with `softprops/action-gh-release` — ask explicitly to add it.
