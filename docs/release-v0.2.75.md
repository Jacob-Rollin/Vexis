# Cutting GitHub Release `v0.2.75`

Desktop version is `0.2.75` in `apps/desktop/package.json`. Auto-update reads **GitHub Releases** (`latest.yml` + NSIS).

**Why 0.2.75:** Ship main through #289 — Discord Rich Presence plus 2026-12-07 dogfood polish (RA Link OSK, showcase pins, streak ladder catalog, banner crop, BootSplash revert, hardcore save focus, in-game medal toast peek, notification icons).

## What’s in 0.2.75

1. **Discord Rich Presence** — menu + in-game activity via `@xhayper/discord-rpc`; Settings → General toggle (default on); https cover large image with uploaded Rich Presence logo asset fallback.
2. **RA Link OSK** — Select/A on Enable in-game hardcore password opens on-screen keyboard.
3. **Showcase pins** — own profile always shows 3 pin slots (stubs for unresolved medals).
4. **Streak ladder** — Iron Calendar / Week of Fire / Month of Embers; backfill from `play_streak_days` on sign-in.
5. **New catalog medals** — First Blood / Hunter ladder + Showcase Start / Full Showcase; Pioneer excludes unwinnable `sys_dj_mode`.
6. **Home + Library banners** — top-right crop with left/down fade (no black gap).
7. **BootSplash** — settle hold revert before Who’s Playing.
8. **Hardcore save confirm** — pad snaps to Resume anyway.
9. **In-game medal toast** — click-through overlay peek when Guide closed + faster mid-play RA refresh.
10. **Notifications** — medal unlock cards always paint a MedalBadge.
11. **Dogfood floor** — `DOGFOOD_MIN_VERSION = 0.2.75`.

## Build artifacts

```bash
pnpm install
pnpm dist:desktop
```

| File | Role |
|------|------|
| `*-0.2.75-win-x64.exe` | NSIS installer |
| `*-0.2.75-portable.exe` | Sideload |
| `latest.yml` | electron-updater feed |

```bash
# pragma: allowlist secret — artifact names use productName
gh release create v0.2.75 \
  apps/desktop/release/*-0.2.75-win-x64.exe \
  apps/desktop/release/*-0.2.75-win-x64.exe.blockmap \
  apps/desktop/release/latest.yml \
  apps/desktop/release/*-0.2.75-portable.exe \
  --title "v0.2.75" \
  --notes-file docs/release-v0.2.75.md
```

Tag **`v0.2.75`** must match `package.json` version for electron-updater. **Publish** the release (do not leave draft).

## Dogfood

1. Prefer NSIS: install the `0.2.75` win-x64 exe, or update from 0.2.74 via System → About / launch modal.
2. Discord desktop running → presence shows In Menu / in-game title.
3. Streak days ≥3 → Iron Calendar unlocks without replaying days; Showcase shows 3 pins.
4. Earn a medal mid-play with Guide closed → overlay toast peek + OS notification.

Companion download (NSIS): see GitHub Release `v0.2.75` assets (`*-win-x64.exe`).
