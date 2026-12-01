# Cutting GitHub Release `v0.2.13`

Desktop version is `0.2.13` in `apps/desktop/package.json`. Auto-update reads **GitHub Releases** (`latest.yml` + NSIS).

**Why 0.2.13:** Ship Guide overlay + N64/handheld netplay (#75), spatial D-pad / bio OSK (#76), and Library **Refresh games** (#78) so NSIS installs on `v0.2.12` get a real newer feed.

## What’s in 0.2.13

1. **#75 — N64 netplay + Guide overlay** — netplay-only N64 determinism preset; GB / GBC / GBA allowlisted; Pass controller; Steam-style always-on-top Guide overlay over borderless RetroArch
2. **#76 — Spatial D-pad + bio OSK** — nearest-neighbor focus across the shell; bio OSK clears residual `1`, shows case on keys, X/Y/shoulders/Start bindings
3. **#78 — Library Refresh games** — controller-friendly rescan from Library header (and System / Settings) so new ROMs in watched folders show up without Explorer
4. Everything already on `main` from #74 / `v0.2.12` (party invites + landing mobile hamburger)

## Build artifacts

```bash
pnpm install
pnpm dist:desktop
```

| File | Role |
|------|------|
| `Vexis-0.2.13-win-x64.exe` | NSIS installer |
| `Vexis-0.2.13-portable.exe` | Sideload |
| `latest.yml` | electron-updater feed |

```bash
gh release create v0.2.13 \
  apps/desktop/release/Vexis-0.2.13-win-x64.exe \
  apps/desktop/release/Vexis-0.2.13-win-x64.exe.blockmap \
  apps/desktop/release/latest.yml \
  apps/desktop/release/Vexis-0.2.13-portable.exe \
  --title "Vexis v0.2.13" \
  --notes-file docs/release-v0.2.13.md
```

Tag **`v0.2.13`** must match `package.json` version for electron-updater. **Publish** the release (do not leave draft).

## Dogfood

1. **From installed NSIS v0.2.12 (or earlier):** launch → Update toast (or System → About → Check for updates) → install 0.2.13.
2. Prefer NSIS over portable.
3. System → About should show installed `0.2.13` after updating.

Companion download:

`https://github.com/Jacob-Rollin/Vexis/releases/download/v0.2.13/Vexis-0.2.13-win-x64.exe`
