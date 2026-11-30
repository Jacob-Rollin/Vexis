# Cutting GitHub Release `v0.2.1`

Desktop version is `0.2.1` in `apps/desktop/package.json`. Auto-update reads **GitHub Releases** (`latest.yml` + NSIS).

Installed **v0.2.0** / **v0.1.0** NSIS builds will quiet-check this feed and prompt Update when assets are published.

**Preferred workflow:** open/merge the PR first → build on Windows → `gh release create` **after merge** (do **not** publish the release before Jacob merges).

## What’s in 0.2.1

- **Asset path fix (packaged Electron):** Vite `base: './'` + `assetUrl()` so avatar pool SVGs and locked `vexis-1-purple.png` resolve under `file://` (absolute `/avatars/…` / `/vexis-1-purple.png` previously hit the FS root → broken images).
- Selected / pool avatar shows in top-left profile chip (Appwrite URL with local pool fallback).
- Locked purple mark in top chrome; window/taskbar/installer icon via `extraResources` + `nativeImage` (never redraw logo).
- **Xbox console Home** (Starfield-style): cinematic hero BG, profile + mark strip, horizontal recent tiles with **thick `#B84DFF` focus ring**, lower featured row — not PC web/sidebar chrome.
- Friends as **Guide overlay** (Y / dock) — not a permanent left focus trap.
- Spatial gamepad focus across the whole UI; A confirm, B back, Y friends.
- Bottom dock + button hints; Controllers / Library / Account / Settings density polish.

## Build artifacts (Windows preferred)

```bash
pnpm install
pnpm dist:desktop
```

Outputs under `apps/desktop/release/`:

| File | Role |
|------|------|
| `Vexis-0.2.1-win-x64.exe` | NSIS installer — **use this** for dogfood + auto-update |
| `Vexis-0.2.1-portable.exe` | Sideload only (no updater path) |
| `latest.yml` | electron-updater feed |
| `*.blockmap` | differential updates |

## Create the Release (after merge)

```bash
gh release create v0.2.1 \
  apps/desktop/release/Vexis-0.2.1-win-x64.exe \
  apps/desktop/release/Vexis-0.2.1-win-x64.exe.blockmap \
  apps/desktop/release/latest.yml \
  --title "Vexis v0.2.1" \
  --notes "Console Home UI (Xbox Starfield-style), fixed packaged avatar/logo assets, Friends guide overlay (Y), spatial pad focus, purple #B84DFF focus rings. BYO files only."
```

Also upload the portable exe if you want it listed. Tag **`v0.2.1`** must match `package.json` version for electron-updater.

## Jacob install / update steps

### Fresh install
1. After release exists: https://github.com/Jacob-Rollin/vexis/releases/tag/v0.2.1
2. Download **`Vexis-0.2.1-win-x64.exe`** (NSIS — not portable).
3. Run installer (unsigned → SmartScreen → More info → Run anyway).
4. Confirm **logo** top-center + **taskbar icon** are the purple mark; Account → Change avatar shows pool images (not broken icons).
5. Pad: D-pad moves focus across Home tiles; **Y** opens Friends guide; **B** closes.

### From installed v0.2.0
1. Launch after `v0.2.1` release assets are live → accept **Update**, or download NSIS from Releases / site.
2. Re-check avatar picker + logo; Home should be full-bleed cinematic rows (no left friends rail).

## Website CTA

Companion web Download links to:

`https://github.com/Jacob-Rollin/vexis/releases/download/v0.2.1/Vexis-0.2.1-win-x64.exe`

Cloudflare must rebuild `apps/web` after merge so the CTA is live.

## Dogfood checklist

1. Packaged avatars load in Choose gamerpic; selected shows in profile chip
2. Top mark + Windows taskbar/installer icon = locked purple PNG (not Electron default)
3. Home: cinematic BG, Continue hero, horizontal tiles, thick purple focus
4. No permanent left sidebar; Friends only via Y / dock overlay
5. Spatial pad focus across dock + tiles; A/B/Y hints
6. Library / game detail / Controllers / Account / Settings still usable
7. BYO ROMs only — Play still needs emulator path
