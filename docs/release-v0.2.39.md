# Cutting GitHub Release `v0.2.39`

Desktop version is `0.2.39` in `apps/desktop/package.json`. Auto-update reads **GitHub Releases** (`latest.yml` + NSIS).

**Why 0.2.39:** Ship the post–0.2.38 polish batch (#172–#182) plus D1 leaderboard snapshots already on main — Store Phase 1, Home flagship, Guide/Profile/Friends/Game Details/Library pad fixes.

## What’s in 0.2.39

1. **Store Phase 1** — legal homebrew catalog + desktop Store tab (#174)
2. **Home flagship** — PS5/Xbox console layout (#178)
3. **Guide save / Home pad** — faster save, ownership flash, shell focus from Home (#172, #180)
4. **Profile modals / scroll** — medal clip, scroll restore, modal focus traps (#181)
5. **Friends leave-off** — restore Friends subtab + friend focus on return (#179)
6. **Game Details polish** — cinematic hero + medal focus (#182)
7. **Library filters / rings** — LT/RT-only filter chips; cover focus rings no longer clip (#175)
8. **Pad cursor hide** — auto-hide cursor while gamepad drives UI (#176)
9. **Bounty dropdown** — Weekly Bounties in account profile menu + pad focus (#173, #177)
10. **D1 leaderboard** — Cloudflare D1 snapshots with Appwrite fallback (#169–#171)

## Build artifacts

```bash
pnpm install
pnpm dist:desktop
```

| File | Role |
|------|------|
| `Vexis-0.2.39-win-x64.exe` | NSIS installer |
| `Vexis-0.2.39-portable.exe` | Sideload |
| `latest.yml` | electron-updater feed |

```bash
gh release create v0.2.39 \
  apps/desktop/release/Vexis-0.2.39-win-x64.exe \
  apps/desktop/release/Vexis-0.2.39-win-x64.exe.blockmap \
  apps/desktop/release/latest.yml \
  apps/desktop/release/Vexis-0.2.39-portable.exe \
  --title "Vexis v0.2.39" \
  --notes-file docs/release-v0.2.39.md
```

Tag **`v0.2.39`** must match `package.json` version for electron-updater. **Publish** the release (do not leave draft).

## Dogfood

1. **From installed NSIS v0.2.38:** launch → Update toast (or System → About → Check for updates) → install 0.2.39.
2. Prefer NSIS over portable.
3. Home → flagship layout; open Store tab (homebrew catalog, no ROM/BIOS bundling).
4. Guide from Home with pad; Profile medal modals + scroll; Friends leave and return.
5. Library LT/RT filter chips; pad cursor hides while navigating.

Companion download:

`https://github.com/Jacob-Rollin/Vexis/releases/download/v0.2.39/Vexis-0.2.39-win-x64.exe`
