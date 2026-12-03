# Cutting GitHub Release `v0.2.42`

Desktop version is `0.2.42` in `apps/desktop/package.json`. Auto-update reads **GitHub Releases** (`latest.yml` + NSIS).

**Why 0.2.42:** Ship #188 dogfood polish + quieter Cartridge Wave ambients (restacked on #189 medal/Appwrite Free-tier cut).

## What’s in 0.2.42

1. **Ambient packs** — Cartridge Wave (default, quiet clean UI bed), Glass Pad, Chip Hush, Off. Multi-voice LFO beds; seamless loops; lower master gain.
2. **Store polish** — Scrollport, covers, Game Details CONFIRM, catalog screenshot URLs.
3. **Guide / Close / Quit** — Side-blade polish; Close hard-kills RetroArch; quit latch.
4. **Controllers** — Xbox/PS5 3-col settings stage.
5. **Friends** — Online/Offline, hub polish.
6. **Weekly Bounties** — Live Tuesday-UTC countdown.
7. **RA / medals** — Soft toast path; Profile medals; #189 gates folded via restack (D1 catalog + awardMedal storm cut).
8. **Home** — Hero soft-fade into charcoal.

## Build artifacts

```bash
pnpm install
pnpm dist:desktop
```

| File | Role |
|------|------|
| `Vexis-0.2.42-win-x64.exe` | NSIS installer |
| `Vexis-0.2.42-portable.exe` | Sideload |
| `latest.yml` | electron-updater feed |

```bash
gh release create v0.2.42 \
  apps/desktop/release/Vexis-0.2.42-win-x64.exe \
  apps/desktop/release/Vexis-0.2.42-win-x64.exe.blockmap \
  apps/desktop/release/latest.yml \
  apps/desktop/release/Vexis-0.2.42-portable.exe \
  --title "Vexis v0.2.42" \
  --notes-file docs/release-v0.2.42.md
```

Tag **`v0.2.42`** must match `package.json` version for electron-updater. **Publish** the release (do not leave draft).

## Dogfood

1. **From installed NSIS v0.2.41:** launch → Update toast (or System → About → Check for updates) → install 0.2.42.
2. Prefer NSIS over portable.
3. Settings → Ambient → Cartridge Wave quiet bed; try Glass Pad / Chip Hush / Off.
4. Store / Guide / Friends / Controllers / Weekly Bounties smoke.
5. Close Game should hard-kill RetroArch.

Companion download:

`https://github.com/Jacob-Rollin/Vexis/releases/download/v0.2.42/Vexis-0.2.42-win-x64.exe`
