# Cutting GitHub Release `v0.2.119`

Desktop version is `0.2.119` in `apps/desktop/package.json`. Auto-update reads **GitHub Releases** (`latest.yml` + NSIS).

**Why 0.2.119:** Batch #384 — stale dogfood clients soft-fail Convex/API mismatches so the update prompt can stay up; durable local fail log for diagnosis.

## What’s in 0.2.119

1. **Stale-client soft-fail** — Convex session bootstrap + `mapConvexProfile` + `ShellErrorBoundary` wrap so first-interact API/schema skew cannot blank the shell past UpdatePrompt.
2. **Server soft-fail** — `profiles.getMyProfile` try/catch returns `null` instead of throwing (deployed with this cut).
3. **Durable fail log** — main + renderer uncaught / Convex soft-fail → `userData/logs/fail.log` (Windows Roaming APPDATA \<productName>\logs\fail.log). No Sentry.
4. **Dogfood floor** — `DOGFOOD_MIN_VERSION = 0.2.119`.

## Build artifacts

```bash
pnpm install
pnpm dist:desktop
```

| File | Role |
|------|------|
| `*-0.2.119-win-x64.exe` | NSIS installer |
| `*-0.2.119-portable.exe` | Sideload |
| `latest.yml` | electron-updater feed |

```bash
# pragma: allowlist secret — artifact names use productName
gh release create v0.2.119 \
  apps/desktop/release/*-0.2.119-win-x64.exe \
  apps/desktop/release/*-0.2.119-win-x64.exe.blockmap \
  apps/desktop/release/latest.yml \
  apps/desktop/release/*-0.2.119-portable.exe \
  --title "v0.2.119" \
  --notes-file docs/release-v0.2.119.md
```

Tag **`v0.2.119`** must match `package.json` version for electron-updater. **Publish** the release (do not leave draft).

## Dogfood

1. Install/update to **0.2.119** (NSIS or in-app update from ≤0.2.118). Prefs / dogfood floor: clients below **0.2.119** are force-updated.
2. Cold start → first click/key/pad should stay up long enough for UpdatePrompt when behind the floor.
3. After a repro crash/soft-fail, attach `%APPDATA%\<productName>\logs\fail.log` (branded userData).

Companion download (NSIS): see GitHub Release `v0.2.119` assets (`*-win-x64.exe`).
