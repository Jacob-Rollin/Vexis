# Cutting GitHub Release `v0.2.58`

Desktop version is `0.2.58` in `apps/desktop/package.json`. Auto-update reads **GitHub Releases** (`latest.yml` + NSIS).

**Why 0.2.58:** v0.2.57 still black-screened after ~1 minute in-app (#244). Nuclear harvest MO kill + time-based scrape/friends/GPU amplifiers.

## What’s in 0.2.58

1. **Black-screen nuclear** — `FOCUS_HARVEST_MO_ENABLED = false`; harvest after paint (no `useLayoutEffect`); rect-only candidates (zero `getComputedStyle`); soft input bumps; wider `ShellErrorBoundary`; Convex idle session bounce removed; ambient LFO 250ms.
2. **Time-based amplifiers** — cold scrape retries demoted (60s/120s/180s); screenshot shelf IPC dropped; friends/notifications signature deps; Library/Home cheap art wash (no per-tile cover blur decode).
3. **Play + Guide** — preserved.
4. **Dogfood floor** — `DOGFOOD_MIN_VERSION = 0.2.58`.

## Build artifacts

```bash
pnpm install
pnpm dist:desktop
```

| File | Role |
|------|------|
| `*-0.2.58-win-x64.exe` | NSIS installer |
| `*-0.2.58-portable.exe` | Sideload |
| `latest.yml` | electron-updater feed |

```bash
# pragma: allowlist secret — artifact names use productName
gh release create v0.2.58 \
  apps/desktop/release/Vexis-0.2.58-win-x64.exe \  # pragma: allowlist secret
  apps/desktop/release/Vexis-0.2.58-win-x64.exe.blockmap \  # pragma: allowlist secret
  apps/desktop/release/latest.yml \
  apps/desktop/release/Vexis-0.2.58-portable.exe \  # pragma: allowlist secret
  --title "v0.2.58" \
  --notes-file docs/release-v0.2.58.md
```

Tag **`v0.2.58`** must match `package.json` version for electron-updater. **Publish** the release (do not leave draft).

## Dogfood

1. Prefer NSIS: install the `0.2.58` win-x64 exe, or update from 0.2.57 via System → About / launch modal.
2. Sit in-app ≥2 minutes on Home/Library with scrape hot — must stay interactive (no black).
3. LB/RB primary tabs with a large library — interactive.
4. Play + Guide overlay still works on an allowlisted title.

Companion download (NSIS):

https://github.com/Jacob-Rollin/Vexis/releases/download/v0.2.58/Vexis-0.2.58-win-x64.exe  # pragma: allowlist secret
