# Cutting GitHub Release `v0.2.121`

Desktop version is `0.2.121` in `apps/desktop/package.json`. Auto-update reads **GitHub Releases** (`latest.yml` + NSIS).

**Why 0.2.121:** Batch #388 — Phase A Not Responding polish (idle ambient wash, harvest time budget, more opaque glass, light skeletons). Follow-up to 0.2.120; still no keep-alive / virtualization.

## What’s in 0.2.121

1. **Idle ambient micro-cover** — `useMicroCoverWash` / `microCoverWashUrl` encode through the same global idle queue (max 2) as `CoverArtImage`.
2. **Time-budget focus harvest** — shell harvest chunks under `FOCUS_HARVEST_BUDGET_MS` across rAF so dense Library nav cannot stall the shell (Guide / Account / Settings / Compare traps preserved).
3. **More opaque glass** — dense plates + no blur on always-on / open-path HUD (tabs, prompts, Friends/notifications, library strip, Friends BPM, game-detail glass, medal toast).
4. **Light skeletons** — cold Friend Profile + Account medals section placeholders; fresh Library tiles after Refresh until cover decode (not full-screen loaders).
5. **Dogfood floor** — `DOGFOOD_MIN_VERSION = 0.2.121`.

## Build artifacts

```bash
pnpm install
pnpm dist:desktop
```

| File | Role |
|------|------|
| `*-0.2.121-win-x64.exe` | NSIS installer |
| `*-0.2.121-portable.exe` | Sideload |
| `latest.yml` | electron-updater feed |

```bash
# pragma: allowlist secret — artifact names use productName
gh release create v0.2.121 \
  apps/desktop/release/*-0.2.121-win-x64.exe \
  apps/desktop/release/*-0.2.121-win-x64.exe.blockmap \
  apps/desktop/release/latest.yml \
  apps/desktop/release/*-0.2.121-portable.exe \
  --title "v0.2.121" \
  --notes-file docs/release-v0.2.121.md
```

Tag **`v0.2.121`** must match `package.json` version for electron-updater. **Publish** the release (do not leave draft).

## Dogfood

1. Install/update to **0.2.121** (NSIS or in-app update from ≤0.2.120). Prefs / dogfood floor: clients below **0.2.121** are force-updated.
2. Cold boot → Who's Playing: confirm less Windows Not Responding (esp. weaker iGPU).
3. LB/RB Home ↔ Library / open Guide + Account: pad focus still lands; harvest should not stall the shell.
4. Library Refresh with new ROMs: prior tiles stay; new tiles shimmer until cover.

Companion download (NSIS): see GitHub Release `v0.2.121` assets (`*-win-x64.exe`).
