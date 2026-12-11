# Cutting GitHub Release `v0.2.89`

Desktop version is `0.2.89` in `apps/desktop/package.json`. Auto-update reads **GitHub Releases** (`latest.yml` + NSIS).

**Why 0.2.89:** #319 dogfood polish — Home/Library cover `object-fit: contain` + upper-left console pills; Friends hub mock (sub-tabs/counts, ~38% list, Online/Offline + Playing, notification filters, quieter chat); Game Details hub (GAME DETAILS eyebrow, wider shell, Details + Medals beside hero, Media below). Keeps #309 dual-mon / F11 / blur / zero-Z focused Menu and #317/#318 Guide overlay-only floor. **No** synopsis/TGDB. **No** installer until this cut.

## What’s in 0.2.89

1. **Home / Library covers** — full box art (no banner/logo crop); upper-left console pills; Home Library `xl` tiles.
2. **Friends hub** — Friends / Parties & Groups / Notifications with counts; Xbox-style split; Message button removed; Parties shell (no voice); notification filters + Join/Decline.
3. **Game Details** — wider content; GAME DETAILS eyebrow; Details + Game Medals beside hero; Media row below; save slots + CTAs preserved.
4. **Dogfood floor** — `DOGFOOD_MIN_VERSION = 0.2.89`.

## Build artifacts

```bash
pnpm install
pnpm dist:desktop
```

| File | Role |
|------|------|
| `*-0.2.89-win-x64.exe` | NSIS installer |
| `*-0.2.89-portable.exe` | Sideload |
| `latest.yml` | electron-updater feed |

```bash
# pragma: allowlist secret — artifact names use productName
gh release create v0.2.89 \
  apps/desktop/release/*-0.2.89-win-x64.exe \
  apps/desktop/release/*-0.2.89-win-x64.exe.blockmap \
  apps/desktop/release/latest.yml \
  apps/desktop/release/*-0.2.89-portable.exe \
  --title "v0.2.89" \
  --notes-file docs/release-v0.2.89.md
```

Tag **`v0.2.89`** must match `package.json` version for electron-updater. **Publish** the release (do not leave draft).

## Dogfood

1. Install/update to **0.2.89** (NSIS or in-app update from ≤0.2.88).
2. Home Jump Back In / Library — full box banners/logos; upper-left SNES/N64/… pills; Library row larger.
3. Friends — sub-tab counts; Online/Offline Playing…; no Message on rows; Notifications filters; quieter YESTERDAY dividers.
4. Game Details — GAME DETAILS eyebrow; Details + medals beside hero; Media below; Play/Host/Favorite/Change Cover + saves work.
5. Guide/FS / dual-mon — no regression vs 0.2.88 / #309.

Companion download (NSIS): see GitHub Release `v0.2.89` assets (`*-win-x64.exe`).
