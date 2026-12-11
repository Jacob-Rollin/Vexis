# Cutting GitHub Release `v0.2.92`

Desktop version is `0.2.92` in `apps/desktop/package.json`. Auto-update reads **GitHub Releases** (`latest.yml` + NSIS).

**Why 0.2.92:** #325 dogfood polish — Change Cover apply/persist everywhere + Clear Cover toggle (RGU-450); Profile signature wash darkened; Showcase full 4-side thin tier borders; equal-width stats HUD with Favorite console (PS1≠PS2); stronger freeze-safe letterbox bleed; sharp console pills on focus. Keeps #323/#324 floor and #309 dual-mon / F11 / blur / zero-Z focused Menu.

## What’s in 0.2.92

1. **Change Cover** — local override paints Details / Home / Library; same button becomes **Clear Cover**.
2. **Profile** — quieter signature wash; Showcase 4-side tier borders; stats HUD equal cells + Favorite (own + friend).
3. **Home covers** — visible freeze-safe letterbox bleed; console pills stay sharp under purple focus ring.
4. **Dogfood floor** — `DOGFOOD_MIN_VERSION = 0.2.92`.

## Build artifacts

```bash
pnpm install
pnpm dist:desktop
```

| File | Role |
|------|------|
| `*-0.2.92-win-x64.exe` | NSIS installer |
| `*-0.2.92-portable.exe` | Sideload |
| `latest.yml` | electron-updater feed |

```bash
# pragma: allowlist secret — artifact names use productName
gh release create v0.2.92 \
  apps/desktop/release/*-0.2.92-win-x64.exe \
  apps/desktop/release/*-0.2.92-win-x64.exe.blockmap \
  apps/desktop/release/latest.yml \
  apps/desktop/release/*-0.2.92-portable.exe \
  --title "v0.2.92" \
  --notes-file docs/release-v0.2.92.md
```

Tag **`v0.2.92`** must match `package.json` version for electron-updater. **Publish** the release (do not leave draft).

## Dogfood

1. Install/update to **0.2.92** (NSIS or in-app update from ≤0.2.91).
2. Change Cover — paint updates Details/Home/Library; Clear Cover restores scrape/Store.
3. Profile — signature text readable; Showcase full borders; Favorite in stats strip.
4. Home — N64/SNES letterbox soft fill visible; focused console pill sharp.
5. Guide/FS / dual-mon — no regression vs 0.2.91 / #309.

Companion download (NSIS): see GitHub Release `v0.2.92` assets (`*-win-x64.exe`).
