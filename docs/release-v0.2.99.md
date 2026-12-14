# Cutting GitHub Release `v0.2.99`

Desktop version is `0.2.99` in `apps/desktop/package.json`. Auto-update reads **GitHub Releases** (`latest.yml` + NSIS).

**Why 0.2.99:** #338 — softer tile letterbox, ringless Sync avatar frames, pool 40 + CSS crop overrides, pad Konami medal unlock. Jacob approved crop (“Looks good”) and asked to merge + update the app.

## What’s in 0.2.99

1. **Softer tile letterbox** — freeze-safe micro-cover letterbox fills on contain covers (Home / Library / Store / Details / Profile).
2. **Avatars** — original pool PNGs restored (no silhouette pixel edits); CSS-only circular crop; pool 38–40 (magma bear / neon potion / cyber fox); Default ringless; Sync color / Medal effect paint 3px frame.
3. **`AVATAR_CROP_OVERRIDES`** — default `scale(1.24)`; 1.30 for 08/12/15/36; 1.35 for 05/40; 1.38 for 03/30. Custom uploads unzoomed.
4. **Pad Konami** — gamepad Konami sequence unlocks Code Breaker medal.
5. **Dogfood floor** — `DOGFOOD_MIN_VERSION = 0.2.99`.

## Build artifacts

```bash
pnpm install
pnpm dist:desktop
```

| File | Role |
|------|------|
| `*-0.2.99-win-x64.exe` | NSIS installer |
| `*-0.2.99-portable.exe` | Sideload |
| `latest.yml` | electron-updater feed |

```bash
# pragma: allowlist secret — artifact names use productName
gh release create v0.2.99 \
  apps/desktop/release/*-0.2.99-win-x64.exe \
  apps/desktop/release/*-0.2.99-win-x64.exe.blockmap \
  apps/desktop/release/latest.yml \
  apps/desktop/release/*-0.2.99-portable.exe \
  --title "v0.2.99" \
  --notes-file docs/release-v0.2.99.md
```

Tag **`v0.2.99`** must match `package.json` version for electron-updater. **Publish** the release (do not leave draft).

## Dogfood

1. Install/update to **0.2.99** (NSIS or in-app update from ≤0.2.98). Prefs / dogfood floor: clients below **0.2.99** are force-updated.
2. Tiles — soft letterbox bands on square/wide art (not black voids).
3. Avatars — Default has no CSS ring; Sync color paints 3px; originals show with CSS crop (esp. 03/05/30/40 overrides).
4. Pad Konami — Code Breaker medal unlocks from gamepad sequence.
5. Guide/FS / dual-mon — no regression vs 0.2.98 / #309.

Companion download (NSIS): see GitHub Release `v0.2.99` assets (`*-win-x64.exe`).
