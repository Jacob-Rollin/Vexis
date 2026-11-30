# Cutting GitHub Release `v0.2.11`

Desktop version is `0.2.11` in `apps/desktop/package.json`. Auto-update reads **GitHub Releases** (`latest.yml` + NSIS).

**Why 0.2.11:** `v0.2.10` already shipped from #67 but `main` still lacked friend-request cancel (#68) and mobile nav/avatar harden (#69). This cut merges #67+#68+#69 onto `main` and publishes a feed tip that covers the final combined tree.

## What’s in 0.2.11

1. **#67 — Obsidian profiles + 0.2.10 baseline** — profile pages Obsidian console bodies (banner/HUD kept); navbar Search players dark chrome; FriendsChatPanel Accept/Deny typing unblocker; everything already packaged in the 0.2.10 Windows build
2. **#68 — Friend cancel + dedupe** — cancel outgoing friend requests (web + desktop); `sendFriendRequest` returns existing pending instead of duplicating
3. **#69 — Mobile Get App + avatars** — hide mobile header Get App / Get Vexis CTAs; harden profile avatar paths and CSS against crop / relative URL breakage
4. Everything already on `main` from #66 (ambient, Guide/Friends, Play→About, auto cores, cover scraper / user_games)

## Build artifacts

```bash
pnpm install
pnpm dist:desktop
```

| File | Role |
|------|------|
| `Vexis-0.2.11-win-x64.exe` | NSIS installer |
| `Vexis-0.2.11-portable.exe` | Sideload |
| `latest.yml` | electron-updater feed |

```bash
gh release create v0.2.11 \
  apps/desktop/release/Vexis-0.2.11-win-x64.exe \
  apps/desktop/release/Vexis-0.2.11-win-x64.exe.blockmap \
  apps/desktop/release/latest.yml \
  apps/desktop/release/Vexis-0.2.11-portable.exe \
  --title "Vexis v0.2.11" \
  --notes-file docs/release-v0.2.11.md
```

Tag **`v0.2.11`** must match `package.json` version for electron-updater. **Publish** the release (do not leave draft).

## Dogfood

1. **From installed NSIS v0.2.10 (or 0.2.9):** launch → Update toast (or System → About → Check for updates) → install 0.2.11.
2. Prefer NSIS over portable.
3. System → About should show installed `0.2.11` after updating.

Companion download:

`https://github.com/Jacob-Rollin/Vexis/releases/download/v0.2.11/Vexis-0.2.11-win-x64.exe`
