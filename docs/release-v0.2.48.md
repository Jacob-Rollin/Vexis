# Cutting GitHub Release `v0.2.48`

Desktop version is `0.2.48` in `apps/desktop/package.json`. Auto-update reads **GitHub Releases** (`latest.yml` + NSIS).

**Why 0.2.48:** Convex cutover Phase 3–4 (medals/RA/VX, parties) + Free-tier hardenings. Fresh Convex accounts only — Appwrite out for social/auth when `VITE_DATA_BACKEND=convex`.

## What’s in 0.2.48

1. **Convex auth** — username+password signup/sign-in on desktop (fresh accounts).
2. **RA → medals + VX** — linking RA imports all discoverable hardcore unlocks (`award_key` `ra:{id}:hc`) and recalculates VX.
3. **Friends / DMs / presence** — Convex friendships, `dm_inbox` unread badge, throttled heartbeat.
4. **Parties** — Convex `game_sessions` / `session_invites` / `user_games`.
5. **Free-tier hardenings** — narrow subs, insert-only medal catalog seed, RA sync-on-link only, pool avatars (no Convex blobs), Appwrite clients skipped when Convex is on.
6. **Dogfood floor** — `DOGFOOD_MIN_VERSION = 0.2.48`.

## Build artifacts

```bash
pnpm install
pnpm dist:desktop
```

| File | Role |
|------|------|
| `Vexis-0.2.48-win-x64.exe` | NSIS installer |
| `Vexis-0.2.48-portable.exe` | Sideload |
| `latest.yml` | electron-updater feed |

```bash
gh release create v0.2.48 \
  apps/desktop/release/Vexis-0.2.48-win-x64.exe \
  apps/desktop/release/Vexis-0.2.48-win-x64.exe.blockmap \
  apps/desktop/release/latest.yml \
  apps/desktop/release/Vexis-0.2.48-portable.exe \
  --title "Vexis v0.2.48" \
  --notes-file docs/release-v0.2.48.md
```

Tag **`v0.2.48`** must match `package.json` version for electron-updater. **Publish** the release (do not leave draft).

## Dogfood

1. **Fresh account only** — create a new username on companion or desktop (Convex). Do not reuse Appwrite logins.
2. Link RetroAchievements on Profile → confirm prior hardcore medals + VX land.
3. Smoke: Messages unread, friends, Multiplayer hub, Medals hub, desktop sign-in.

Companion download:

`https://github.com/Jacob-Rollin/Vexis/releases/download/v0.2.48/Vexis-0.2.48-win-x64.exe`
