# Cutting GitHub Release `v0.2.49`

Desktop version is `0.2.49` in `apps/desktop/package.json`. Auto-update reads **GitHub Releases** (`latest.yml` + NSIS).

**Why 0.2.49:** First post-migration dogfood cut after Convex Free-tier caches/RA unify + TiDB cold catalog warehouse. Includes everything on `main` through #223–#226.

## What’s in 0.2.49

1. **TiDB catalog warehouse (#226)** — Worker serves static games defs from TiDB when seeded; D1 remains fallback/cache.
2. **Profile / usage caches (#225)** — durable static caches + live social Convex reads.
3. **RA unify (#224)** — Convex RA link/unlink aligned on web + desktop.
4. **Usage efficiency (#223)** — Free-tier hardenings already on main.
5. **Dogfood floor** — `DOGFOOD_MIN_VERSION = 0.2.49`.

## Build artifacts

```bash
pnpm install
pnpm dist:desktop
```

| File | Role |
|------|------|
| `Vexis-0.2.49-win-x64.exe` | NSIS installer |
| `Vexis-0.2.49-portable.exe` | Sideload |
| `latest.yml` | electron-updater feed |

```bash
gh release create v0.2.49 \
  apps/desktop/release/Vexis-0.2.49-win-x64.exe \
  apps/desktop/release/Vexis-0.2.49-win-x64.exe.blockmap \
  apps/desktop/release/latest.yml \
  apps/desktop/release/Vexis-0.2.49-portable.exe \
  --title "Vexis v0.2.49" \
  --notes-file docs/release-v0.2.49.md
```

Tag **`v0.2.49`** must match `package.json` version for electron-updater. **Publish** the release (do not leave draft).

## Dogfood (first Convex-era desktop sign-in)

1. Prefer NSIS: install `Vexis-0.2.49-win-x64.exe`, or launch existing NSIS install and take the Update toast to 0.2.49.
2. Create / sign in with a **fresh Convex** username (not Appwrite).
3. Confirm Store / Home / Library load; Worker catalog healthy (`hasTidb` when secrets set).
4. Link RA on Profile if testing medals/VX.

**Deploy reminder:** run `npx convex deploy` if not done since #224/#225.

Companion download:

`https://github.com/Jacob-Rollin/Vexis/releases/download/v0.2.49/Vexis-0.2.49-win-x64.exe`
