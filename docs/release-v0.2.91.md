# Cutting GitHub Release `v0.2.91`

Desktop version is `0.2.91` in `apps/desktop/package.json`. Auto-update reads **GitHub Releases** (`latest.yml` + NSIS).

**Why 0.2.91:** #323 dogfood polish — Home/Library cover size unify + freeze-safe letterbox bleed; Friends chat time clusters + bubble readability; Profile HUD strip + Friend parity (signature wash, Showcase size, Apex indigo, hide Medals unlock count); Settings Audio ambient/SFX pad focus stays in pane. Keeps #309 dual-mon / F11 / blur / zero-Z focused Menu and #317/#318 Guide overlay-only floor. **No** SGDB/#1, **no** Quick Chat pill strip, **no** synopsis/TGDB.

## What’s in 0.2.91

1. **Covers** — Jump Back In + Home Library **15.5rem** / 3:4; shared `.cover-letterbox-bleed` (no blur dual-decode).
2. **Friends chat** — 5m time clusters; left list height stretch; readable bubbles.
3. **Profile** — single stats HUD; Friend Showcase matches own size; signature soft backdrop; Apex `#6366F1`.
4. **Settings Audio** — selecting ambient/SFX keeps pad focus in the Audio pane.
5. **Dogfood floor** — `DOGFOOD_MIN_VERSION = 0.2.91`.

## Build artifacts

```bash
pnpm install
pnpm dist:desktop
```

| File | Role |
|------|------|
| `*-0.2.91-win-x64.exe` | NSIS installer |
| `*-0.2.91-portable.exe` | Sideload |
| `latest.yml` | electron-updater feed |

```bash
# pragma: allowlist secret — artifact names use productName
gh release create v0.2.91 \
  apps/desktop/release/*-0.2.91-win-x64.exe \
  apps/desktop/release/*-0.2.91-win-x64.exe.blockmap \
  apps/desktop/release/latest.yml \
  apps/desktop/release/*-0.2.91-portable.exe \
  --title "v0.2.91" \
  --notes-file docs/release-v0.2.91.md
```

Tag **`v0.2.91`** must match `package.json` version for electron-updater. **Publish** the release (do not leave draft).

## Dogfood

1. Install/update to **0.2.91** (NSIS or in-app update from ≤0.2.90).
2. Home/Library — larger covers + soft letterbox bleed; no freeze.
3. Friends chat — time stamps ≥5m; bubbles readable; left list full height.
4. Profile / Friend Profile — shared HUD strip; Showcase size match; signature wash when cached.
5. Settings → Audio — pick ambient/SFX, Up/Down stays in Audio pane.
6. Guide/FS / dual-mon — no regression vs 0.2.90 / #309.

Companion download (NSIS): see GitHub Release `v0.2.91` assets (`*-win-x64.exe`).
