# Cutting GitHub Release `v0.2.10`

Desktop version is `0.2.10` in `apps/desktop/package.json`. Auto-update reads **GitHub Releases** (`latest.yml` + NSIS).

**Why 0.2.10:** Ship the post-#66 combined console stack to Windows (ambient, Guide/Friends, Play/About, auto cores, cover scraper / user_games era) plus companion profile Obsidian body + navbar search chrome fixes. Gives NSIS `0.2.9` installs a real newer feed.

## What’s in 0.2.10

1. **Ambient** — menu pad ambience that ducks on game launch
2. **Guide / Friends** — Guide overlay + social accept/deny polish from the #66 stack
3. **Play → About** — Play opens About; System → About stays the update surface
4. **Auto cores** — automatic RetroArch core download path
5. **Companion** — profile pages Obsidian console bodies again (banner/HUD kept); navbar “Search players…” no longer shows a misplaced white ring
6. Everything merged on `main` in #66 (and follow-up profile/search fix)

## Build artifacts

```bash
pnpm install
pnpm dist:desktop
```

| File | Role |
|------|------|
| `Vexis-0.2.10-win-x64.exe` | NSIS installer |
| `Vexis-0.2.10-portable.exe` | Sideload |
| `latest.yml` | electron-updater feed |

```bash
gh release create v0.2.10 \
  apps/desktop/release/Vexis-0.2.10-win-x64.exe \
  apps/desktop/release/Vexis-0.2.10-win-x64.exe.blockmap \
  apps/desktop/release/latest.yml \
  apps/desktop/release/Vexis-0.2.10-portable.exe \
  --title "Vexis v0.2.10" \
  --notes-file docs/release-v0.2.10.md
```

Tag **`v0.2.10`** must match `package.json` version for electron-updater. **Publish** the release (do not leave draft).

## Dogfood

1. **From installed NSIS v0.2.9:** launch → Update toast (or System → About → Check for updates) → install 0.2.10.
2. Prefer NSIS over portable.
3. System → About should show installed `0.2.10` after updating.

Companion download:

`https://github.com/Jacob-Rollin/Vexis/releases/download/v0.2.10/Vexis-0.2.10-win-x64.exe`
