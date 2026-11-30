# Cutting GitHub Release `v0.2.8`

Desktop version is `0.2.8` in `apps/desktop/package.json`. Auto-update reads **GitHub Releases** (`latest.yml` + NSIS).

**Why 0.2.8:** Fix missing Vexis Start Menu / desktop / taskbar icon (Linux CI skipped Wine rcedit) and harden electron-updater so published releases update in-app. Stacks post-#47 main (Big Picture, lobbies, medals, profile, PS HUD).

## What’s in 0.2.8

1. **Desktop icon** — `afterPack` embeds locked `build/icon.ico` into `Vexis.exe` (resedit, no Wine)
2. **NSIS icons** — installer / uninstaller / header stay on the same locked raster
3. **Auto-update** — explicit GitHub feed, `latest` channel, `verifyUpdateCodeSignature: false` for unsigned dogfood
4. Everything merged on `main` after `v0.2.7` (PR #47 combined release)

## Build artifacts

```bash
pnpm install
pnpm dist:desktop
```

| File | Role |
|------|------|
| `Vexis-0.2.8-win-x64.exe` | NSIS installer |
| `Vexis-0.2.8-portable.exe` | Sideload |
| `latest.yml` | electron-updater feed |

```bash
gh release create v0.2.8 \
  apps/desktop/release/Vexis-0.2.8-win-x64.exe \
  apps/desktop/release/Vexis-0.2.8-win-x64.exe.blockmap \
  apps/desktop/release/latest.yml \
  apps/desktop/release/Vexis-0.2.8-portable.exe \
  --title "Vexis v0.2.8" \
  --notes-file docs/release-v0.2.8.md
```

Tag **`v0.2.8`** must match `package.json` version for electron-updater. **Publish** the release (do not leave draft).

## Dogfood

1. **From installed NSIS v0.2.7:** launch → Update toast → install. Icon may need one Windows icon-cache refresh if shortcuts look stale.
2. **Fresh / icon stuck:** uninstall → install `Vexis-0.2.8-win-x64.exe` once → future updates in-app.
3. Prefer NSIS over portable.

Companion download:

`https://github.com/Jacob-Rollin/Vexis/releases/download/v0.2.8/Vexis-0.2.8-win-x64.exe`
