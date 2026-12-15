# Cutting GitHub Release `v0.2.118`

Desktop version is `0.2.118` in `apps/desktop/package.json`. Auto-update reads **GitHub Releases** (`latest.yml` + NSIS).

**Why 0.2.118:** Batch #382 — Friend Profile Head-to-Head Compare widen/mock match + Convex `play_seconds` session-end sync for accurate Compare playtime after 0.2.117 dogfood.

## What’s in 0.2.118

1. **Compare widen** — `540px` / `92vw` glass modal; You+Sync | VS pill | Friend+Sync; white vs indigo split bars with gap; Common Ground horizontal pill.
2. **Playtime** — You = local hours; Friend = Convex `play_seconds` when present else **0.1h** floor (no more `play_count × 60` invention).
3. **Cloud play_seconds** — optional on `user_games`; `playSecondsAdd` piggybacks session-end upsert (no extra mutation; 12h clamp). Deployed with this cut.
4. **Dogfood floor** — `DOGFOOD_MIN_VERSION = 0.2.118`.

## Build artifacts

```bash
pnpm install
pnpm dist:desktop
```

| File | Role |
|------|------|
| `*-0.2.118-win-x64.exe` | NSIS installer |
| `*-0.2.118-portable.exe` | Sideload |
| `latest.yml` | electron-updater feed |

```bash
# pragma: allowlist secret — artifact names use productName
gh release create v0.2.118 \
  apps/desktop/release/*-0.2.118-win-x64.exe \
  apps/desktop/release/*-0.2.118-win-x64.exe.blockmap \
  apps/desktop/release/latest.yml \
  apps/desktop/release/*-0.2.118-portable.exe \
  --title "v0.2.118" \
  --notes-file docs/release-v0.2.118.md
```

Tag **`v0.2.118`** must match `package.json` version for electron-updater. **Publish** the release (do not leave draft).

## Dogfood

1. Install/update to **0.2.118** (NSIS or in-app update from ≤0.2.117). Prefs / dogfood floor: clients below **0.2.118** are force-updated.
2. Friends → Friend Profile → Compare: wider modal, VS pill, white/indigo bars with gap, Common Ground pill; B closes Compare.
3. Play → exit a game: Convex shelf gains `play_seconds`; peer Compare shows real hours after sync (else 0.1h).

Companion download (NSIS): see GitHub Release `v0.2.118` assets (`*-win-x64.exe`).
