# Cutting GitHub Release `v0.2.93`

Desktop version is `0.2.93` in `apps/desktop/package.json`. Auto-update reads **GitHub Releases** (`latest.yml` + NSIS).

**Why 0.2.93:** #327 dogfood polish — aspect-aware cover fill + Details frame lock; Store SGDB covers / hero / pills / Install-Play pad; View alone opens Account (View+Menu stays Guide) with footer View glyph; Friend Profile Medals grid full tier-colored borders matching own Showcase/Medals. Keeps #325/#326 floor and #309 dual-mon / F11 / blur / zero-Z focused Menu.

## What’s in 0.2.93

1. **Covers** — tall → cover, square/wide → contain + freeze-safe letterbox bleed; Details fixed 17.5rem × 3:4.
2. **Store** — SGDB 600×900 catalog art; painted Featured hero; larger pills; A Install/Play, X Details.
3. **View / Account** — Select alone toggles Account (same as profile badge); Select+Start chord stays Guide; footer shows View next to Guide/Y.
4. **Friend Medals** — Medals grid uses full 4-side Standard/Enhanced/Elite/Apex tier borders (parity with Showcase).
5. **Dogfood floor** — `DOGFOOD_MIN_VERSION = 0.2.93`.

## Build artifacts

```bash
pnpm install
pnpm dist:desktop
```

| File | Role |
|------|------|
| `*-0.2.93-win-x64.exe` | NSIS installer |
| `*-0.2.93-portable.exe` | Sideload |
| `latest.yml` | electron-updater feed |

```bash
# pragma: allowlist secret — artifact names use productName
gh release create v0.2.93 \
  apps/desktop/release/*-0.2.93-win-x64.exe \
  apps/desktop/release/*-0.2.93-win-x64.exe.blockmap \
  apps/desktop/release/latest.yml \
  apps/desktop/release/*-0.2.93-portable.exe \
  --title "v0.2.93" \
  --notes-file docs/release-v0.2.93.md
```

Tag **`v0.2.93`** must match `package.json` version for electron-updater. **Publish** the release (do not leave draft).

## Dogfood

1. Install/update to **0.2.93** (NSIS or in-app update from ≤0.2.92).
2. Covers — tall art fills; wide letterbox soft fill; Details custom cover stays framed.
3. Store — SGDB cards; A installs/plays; X opens Details.
4. View alone → Account; View+Menu → Guide; footer shows View + Guide glyphs.
5. Friend Profile Medals — full tier borders (Standard/Enhanced/Elite/Apex).
6. Guide/FS / dual-mon — no regression vs 0.2.92 / #309.

Companion download (NSIS): see GitHub Release `v0.2.93` assets (`*-win-x64.exe`).
