# Cutting GitHub Release `v0.2.12`

Desktop version is `0.2.12` in `apps/desktop/package.json`. Auto-update reads **GitHub Releases** (`latest.yml` + NSIS).

**Why 0.2.12:** Ship netplay party invites (#73) and landing mobile SiteChrome hamburger (#72) so NSIS installs on `v0.2.11` get a real newer feed.

## What’s in 0.2.12

1. **#73 — Party invites + RetroArch relay** — host Play on NES / SNES / Genesis / N64 creates a MITM relay lobby; friends Accept/Decline from desktop bell / Friends; guests join via Accept or `vexis://join/{sessionId}`; web Multiplayer hands off to desktop
2. **#72 — Landing mobile hamburger** — mobile `/` wraps in `SiteChrome` like `/profile` (three-line hamburger + drawer; no secondary link strip)
3. Everything already on `main` from #70 / `v0.2.11` (friends cancel, Obsidian profiles, mobile chrome)

## Build artifacts

```bash
pnpm install
pnpm dist:desktop
```

| File | Role |
|------|------|
| `Vexis-0.2.12-win-x64.exe` | NSIS installer |
| `Vexis-0.2.12-portable.exe` | Sideload |
| `latest.yml` | electron-updater feed |

```bash
gh release create v0.2.12 \
  apps/desktop/release/Vexis-0.2.12-win-x64.exe \
  apps/desktop/release/Vexis-0.2.12-win-x64.exe.blockmap \
  apps/desktop/release/latest.yml \
  apps/desktop/release/Vexis-0.2.12-portable.exe \
  --title "Vexis v0.2.12" \
  --notes-file docs/release-v0.2.12.md
```

Tag **`v0.2.12`** must match `package.json` version for electron-updater. **Publish** the release (do not leave draft).

## Dogfood

1. **From installed NSIS v0.2.11 (or 0.2.10):** launch → Update toast (or System → About → Check for updates) → install 0.2.12.
2. Prefer NSIS over portable.
3. System → About should show installed `0.2.12` after updating.

Companion download:

`https://github.com/Jacob-Rollin/Vexis/releases/download/v0.2.12/Vexis-0.2.12-win-x64.exe`
