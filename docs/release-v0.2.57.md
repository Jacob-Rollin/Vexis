# Cutting GitHub Release `v0.2.57`

Desktop version is `0.2.57` in `apps/desktop/package.json`. Auto-update reads **GitHub Releases** (`latest.yml` + NSIS).

**Why 0.2.57:** Page-cycle lag → black screen (#242). Same main-thread thrash class as #238/#240 — harvest-on-nav + opacity-0 fade while covers/scrape still hot.

## What’s in 0.2.57

1. **Page-cycle thrash / black screen** — dense tiles skip `getComputedStyle`; MO ignores tabindex + non-focusable attrs; trailing focusTick; scrape 48ms batch + UI-only IPC; memo Library/Home cards; fade-up never starts at opacity 0; useGamepad `focusSetKey` + `isConnected`; ShellErrorBoundary.
2. **Play + Guide** — unchanged / preserved.
3. **Dogfood floor** — `DOGFOOD_MIN_VERSION = 0.2.57`.

## Build artifacts

```bash
pnpm install
pnpm dist:desktop
```

| File | Role |
|------|------|
| `*-0.2.57-win-x64.exe` | NSIS installer |
| `*-0.2.57-portable.exe` | Sideload |
| `latest.yml` | electron-updater feed |

```bash
# pragma: allowlist secret — artifact names use productName
gh release create v0.2.57 \
  apps/desktop/release/Vexis-0.2.57-win-x64.exe \  # pragma: allowlist secret
  apps/desktop/release/Vexis-0.2.57-win-x64.exe.blockmap \  # pragma: allowlist secret
  apps/desktop/release/latest.yml \
  apps/desktop/release/Vexis-0.2.57-portable.exe \  # pragma: allowlist secret
  --title "v0.2.57" \
  --notes-file docs/release-v0.2.57.md
```

Tag **`v0.2.57`** must match `package.json` version for electron-updater. **Publish** the release (do not leave draft).

## Dogfood

1. Prefer NSIS: install the `0.2.57` win-x64 exe, or update from 0.2.56 via System → About / launch modal.
2. LB/RB Home↔Store↔Library↔Friends↔Profile with a large library + scrape hot — must stay interactive (no lag→black).
3. Play + Guide overlay still works on an allowlisted title.

Companion download (NSIS):

https://github.com/Jacob-Rollin/Vexis/releases/download/v0.2.57/Vexis-0.2.57-win-x64.exe  # pragma: allowlist secret
