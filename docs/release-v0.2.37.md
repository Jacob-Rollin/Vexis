# Cutting GitHub Release `v0.2.37`

Desktop version is `0.2.37` in `apps/desktop/package.json`. Auto-update reads **GitHub Releases** (`latest.yml` + NSIS).

**Why 0.2.37:** Ship Jacob’s Library ARCHIVE orphan fix from PR **#161** (prune missing paths on sync; rematch unzipped ROMs).

## What’s in 0.2.37

1. **Prune missing ROMs** — Refresh / folder-watch drop shelf rows whose `filePath` no longer exists
2. **Archive → extracted rematch** — keep the same local id so favorites, playtime, and `loc_*` cloud rows stay linked; reclassify to the real console system
3. **ARCHIVE filter counts** — update after prune; drop Archive when a real ROM of the same title already exists
4. **Cloud favorites** — rematched favorites re-upsert `console_system` on `user_games`

## Build artifacts

```bash
pnpm install
pnpm dist:desktop
```

| File | Role |
|------|------|
| `Vexis-0.2.37-win-x64.exe` | NSIS installer |
| `Vexis-0.2.37-portable.exe` | Sideload |
| `latest.yml` | electron-updater feed |

```bash
gh release create v0.2.37 \
  apps/desktop/release/Vexis-0.2.37-win-x64.exe \
  apps/desktop/release/Vexis-0.2.37-win-x64.exe.blockmap \
  apps/desktop/release/latest.yml \
  apps/desktop/release/Vexis-0.2.37-portable.exe \
  --title "Vexis v0.2.37" \
  --notes-file docs/release-v0.2.37.md
```

Tag **`v0.2.37`** must match `package.json` version for electron-updater. **Publish** the release (do not leave draft).

## Dogfood

1. **From installed NSIS v0.2.36:** launch → Update toast (or System → About → Check for updates) → install 0.2.37.
2. Prefer NSIS over portable.
3. Scan zips → Archive filter → unzip + delete zips → **Refresh games** → Archive orphans gone / relinked.
4. Favorited Archive title keeps favorite after rematch.

Companion download:

`https://github.com/Jacob-Rollin/Vexis/releases/download/v0.2.37/Vexis-0.2.37-win-x64.exe`
