# Cutting GitHub Release `v0.2.127`

Desktop version is `0.2.127` in `apps/desktop/package.json`. Auto-update reads **GitHub Releases** (`latest.yml` + NSIS).

**Why 0.2.127:** Batch #400 — Convex DB I/O gates (desktop medals/Guide profile, web pathname + Friends-tab listMine) + slim viewer-scoped `listCatalog` (deployed to `uncommon-fly-691`).

## What’s in 0.2.127

1. **Desktop medals / Guide profile gates** — fat medals catalog/mine/trophies only while Account or Friend Profile is active; overlay `getMyProfile` only while Guide is open.
2. **Web medals pathname gate** — catalog/unlocks/trophies live only on Profile + Medals routes.
3. **Web Profile Friends-tab `listMine`** — live friends+presence on Friends tab; Overview/Medals keep last paint; peer Add/Accept chrome still live.
4. **Slim `listCatalog`** — system seed + viewer-owned/`by_medalId` + trophy-healed RA titles (no global `.take(2000)`).
5. **Dogfood floor** — `DOGFOOD_MIN_VERSION = 0.2.127`. Soft-reject Named_Titles stays.

## Build artifacts

```bash
pnpm install
pnpm dist:desktop
```

| File | Role |
|------|------|
| `*-0.2.127-win-x64.exe` | NSIS installer |
| `*-0.2.127-portable.exe` | Sideload |
| `latest.yml` | electron-updater feed |

```bash
# pragma: allowlist secret — artifact names use productName
gh release create v0.2.127 \
  apps/desktop/release/*-0.2.127-win-x64.exe \
  apps/desktop/release/*-0.2.127-win-x64.exe.blockmap \
  apps/desktop/release/latest.yml \
  apps/desktop/release/*-0.2.127-portable.exe \
  --title "v0.2.127" \
  --notes-file docs/release-v0.2.127.md
```
