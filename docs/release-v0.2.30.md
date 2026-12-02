# Cutting GitHub Release `v0.2.30`

Desktop version is `0.2.30` in `apps/desktop/package.json`. Auto-update reads **GitHub Releases** (`latest.yml` + NSIS).

**Why 0.2.30:** Ship the pre-rendered Controller Tester + landing Controllers art (#138) so NSIS installs on `v0.2.29` pick up the new Settings → Controllers experience.

## What’s in 0.2.30

1. **#138 — Controller Tester + landing pad art** — sharp-sliced Standard / Dual-Stick PNGs, shared `<ControllerTester />` with Jacob’s verbatim hotspot %, Electric Indigo rings, Desktop Settings embed, website Controllers section
2. Everything already on `main` from `v0.2.29` (free-tier efficiency, console polish, pre-release living-room fixes)

## Build artifacts

```bash
pnpm install
pnpm dist:desktop
```

| File | Role |
|------|------|
| `Vexis-0.2.30-win-x64.exe` | NSIS installer |
| `Vexis-0.2.30-portable.exe` | Sideload |
| `latest.yml` | electron-updater feed |

```bash
gh release create v0.2.30 \
  apps/desktop/release/Vexis-0.2.30-win-x64.exe \
  apps/desktop/release/Vexis-0.2.30-win-x64.exe.blockmap \
  apps/desktop/release/latest.yml \
  apps/desktop/release/Vexis-0.2.30-portable.exe \
  --title "Vexis v0.2.30" \
  --notes-file docs/release-v0.2.30.md
```

Tag **`v0.2.30`** must match `package.json` version for electron-updater. **Publish** the release (do not leave draft).

## Dogfood

1. **From installed NSIS v0.2.29 (or earlier):** launch → Update toast (or System → About → Check for updates) → install 0.2.30.
2. Prefer NSIS over portable.
3. Settings → Controllers: Standard / Dual-Stick toggle; hotspot rings land on buttons; PS pad auto Dual-Stick.
4. Landing Controllers section shows sliced PNG art.

Companion download:

`https://github.com/Jacob-Rollin/Vexis/releases/download/v0.2.30/Vexis-0.2.30-win-x64.exe`
