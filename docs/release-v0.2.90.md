# Cutting GitHub Release `v0.2.90`

Desktop version is `0.2.90` in `apps/desktop/package.json`. Auto-update reads **GitHub Releases** (`latest.yml` + NSIS).

**Why 0.2.90:** #321 dogfood polish — Game Details header banner restored; Media left beside Game Medals; Details typography tightened; Back top-left; Friends hub sub-tabs show online + unread counts (not totals). Keeps #309 dual-mon / F11 / blur / zero-Z focused Menu and #317/#318 Guide overlay-only floor. **No** synopsis/TGDB.

## What’s in 0.2.90

1. **Game Details layout** — full-bleed hero banner (local art); Media | Medals lower row; compact Details panel; Back top-left.
2. **Friends hub counts** — Friends (N) = online; Notifications (N) = unread; Parties unlabeled.
3. **Dogfood floor** — `DOGFOOD_MIN_VERSION = 0.2.90`.

## Build artifacts

```bash
pnpm install
pnpm dist:desktop
```

| File | Role |
|------|------|
| `*-0.2.90-win-x64.exe` | NSIS installer |
| `*-0.2.90-portable.exe` | Sideload |
| `latest.yml` | electron-updater feed |

```bash
# pragma: allowlist secret — artifact names use productName
gh release create v0.2.90 \
  apps/desktop/release/*-0.2.90-win-x64.exe \
  apps/desktop/release/*-0.2.90-win-x64.exe.blockmap \
  apps/desktop/release/latest.yml \
  apps/desktop/release/*-0.2.90-portable.exe \
  --title "v0.2.90" \
  --notes-file docs/release-v0.2.90.md
```

Tag **`v0.2.90`** must match `package.json` version for electron-updater. **Publish** the release (do not leave draft).

## Dogfood

1. Install/update to **0.2.90** (NSIS or in-app update from ≤0.2.89).
2. Game Details — hero banner behind cover/title/CTAs/Details; Media left · Medals right; Back top-left; Play/Host/Favorite/Change Cover + saves.
3. Friends — Friends (online N); Notifications (unread N); Parties no count.
4. Guide/FS / dual-mon — no regression vs 0.2.89 / #309.

Companion download (NSIS): see GitHub Release `v0.2.90` assets (`*-win-x64.exe`).
