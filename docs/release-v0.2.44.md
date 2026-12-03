# Cutting GitHub Release `v0.2.44`

Desktop version is `0.2.44` in `apps/desktop/package.json`. Auto-update reads **GitHub Releases** (`latest.yml` + NSIS).

**Why 0.2.44:** Ship #196 autoupdater dogfood hygiene + #197 D1 profile/games/unlock-count snapshots (Free-tier reads).

## What’s in 0.2.44

1. **Autoupdater hygiene (#196)** — Portable builds skip electron-updater; dogfood floor force-toast when below min; single updater setup guard.
2. **D1 snapshots (#197)** — Public profile cards, anonymized medal unlock counts, and games_library shelf/search read Worker D1 only (no Appwrite dual-read). Auth / friends / DMs / live presence stay Appwrite.
3. **Dogfood floor** — `DOGFOOD_MIN_VERSION = 0.2.44`.

## Build artifacts

```bash
pnpm install
pnpm dist:desktop
```

| File | Role |
|------|------|
| `Vexis-0.2.44-win-x64.exe` | NSIS installer |
| `Vexis-0.2.44-portable.exe` | Sideload |
| `latest.yml` | electron-updater feed |

```bash
gh release create v0.2.44 \
  apps/desktop/release/Vexis-0.2.44-win-x64.exe \
  apps/desktop/release/Vexis-0.2.44-win-x64.exe.blockmap \
  apps/desktop/release/latest.yml \
  apps/desktop/release/Vexis-0.2.44-portable.exe \
  --title "Vexis v0.2.44" \
  --notes-file docs/release-v0.2.44.md
```

Tag **`v0.2.44`** must match `package.json` version for electron-updater. **Publish** the release (do not leave draft).

## Dogfood

1. **From installed NSIS v0.2.43 (or older):** launch → Update toast (required if below 0.2.44) → install 0.2.44.
2. Prefer NSIS over portable; quit portable if NSIS is installed.
3. Confirm Worker `/api/health` has `hasD1: true` and profile-cards / medal-unlock-counts syncs are warm.

Companion download:

`https://github.com/Jacob-Rollin/Vexis/releases/download/v0.2.44/Vexis-0.2.44-win-x64.exe`
