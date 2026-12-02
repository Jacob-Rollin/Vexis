# Cutting GitHub Release `v0.2.32`

Desktop version is `0.2.32` in `apps/desktop/package.json`. Auto-update reads **GitHub Releases** (`latest.yml` + NSIS).

**Why 0.2.32:** Ship the combined desktop polish batch (#146–#151) so installs on `v0.2.31` pick up screenshots, Guide isolation, Home/Details banners, Friends chat, Library, and Profile UX.

## What’s in 0.2.32

1. **#146 — Game Details screenshots (CSP)** — RA/Libretro screenshot hosts allowed; Friends section tabs underline-only
2. **#147 — Guide overlay isolation** — in-game Guide stays clear of Steam BPM and RA Quick Menu
3. **#148 — Home/Details banners** — focus-driven Home banner; equal Details CTAs
4. **#149 — Friends chat redesign** — Xbox/PS5/Discord 10-foot chat (clustered bubbles, rich header, quick replies)
5. **#150 — Library console polish** — My games full-height grid, status strip, larger cards, favorite star
6. **#151 — Profile gamer card** — Xbox/PS5 identity stack, action pills, favorite/recent strip, denser medals

## Build artifacts

```bash
pnpm install
pnpm dist:desktop
```

| File | Role |
|------|------|
| `Vexis-0.2.32-win-x64.exe` | NSIS installer |
| `Vexis-0.2.32-portable.exe` | Sideload |
| `latest.yml` | electron-updater feed |

```bash
gh release create v0.2.32 \
  apps/desktop/release/Vexis-0.2.32-win-x64.exe \
  apps/desktop/release/Vexis-0.2.32-win-x64.exe.blockmap \
  apps/desktop/release/latest.yml \
  apps/desktop/release/Vexis-0.2.32-portable.exe \
  --title "Vexis v0.2.32" \
  --notes-file docs/release-v0.2.32.md
```

Tag **`v0.2.32`** must match `package.json` version for electron-updater. **Publish** the release (do not leave draft).

## Dogfood

1. **From installed NSIS v0.2.31 (or earlier):** launch → Update toast (or System → About → Check for updates) → install 0.2.32.
2. Prefer NSIS over portable.
3. Game Details screenshots load; Friends tabs underline-only (LT/RT).
4. In-game Guide → Resume returns to game (no Steam/RA steal).
5. Library My games fills height; Profile shows gamer-card identity + medals.

Companion download:

`https://github.com/Jacob-Rollin/Vexis/releases/download/v0.2.32/Vexis-0.2.32-win-x64.exe`
